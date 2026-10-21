//clerkClient - It lets your backend communicate directly with Clerk's servers to fetch user profiles, check sessions, and manage users.
import { clerkClient } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";

import userModel from "../models/user.models.js";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  )
}

export async function resolveAppUserMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const clerkUserId = req.clerkUserId

  if (!clerkUserId) {
    res.status(401).json({
      code: "UNAUTHENTICATED",
      message: "A verified Clerk identity is required. "
    })
    return;
  }

  try {
    //Reuse the MongoDB user if this Clerk account has already been provisioned.
    const existingUser = await userModel.findOne(
      { clerkUserId }
    )
      .select('_id')//it's fast: It uses .select("_id") to fetch only the MongoDB ID, keeping database overhead to an absolute minimum.

    if (existingUser) {
      req.userId = existingUser._id.toString()
      next()
      return;
    }

    //If this clerk account has not yet been provisioned, start the mapping by fetching the clerk user  profile from clerk's servers.

    const clerkUser = await clerkClient.users.getUser(clerkUserId)

    const username = clerkUser.username?.trim()

    if (!username) {
      res.status(409).json({
        code: "Profile Incomplete",
        message: "A username is required to create your profile"
      })
      return;
    }

    const primaryEmail = clerkUser.emailAddresses.find(
      (email) => email.id === clerkUser.primaryEmailAddressId
    )?.emailAddress

    const profile = {
      clerkUserId,
      username,
      ...(primaryEmail
        ? { email: primaryEmail.toLowerCase() }
        : {}),

      ...(clerkUser.firstName
        ? { firstName: clerkUser.firstName }
        : {}),

      ...(clerkUser.lastName
        ? { lastName: clerkUser.lastName }
        : {}),

      ...(clerkUser.imageUrl
        ? { imageUrl: clerkUser.imageUrl }
        : {})
    }

    let appUser;

    try {//Race condition: If two requests for the same Clerk user hit the server at the same time, both will try to create a new MongoDB user. The first one will succeed, and the second one will fail with a duplicate key error. This is expected behavior, so we catch that specific error and ignore it. The second request will then find the existing user in the next step.
      appUser = await userModel.create(profile);
    } catch (error: unknown) {

      if (!isDuplicateKeyError(error)) {
        throw error
      }

      //since this is middleware are not to stop and send 409 but to oversee it and send req.userId to the controllers
      const userCreatedByConcurrentRequest = await userModel.findOne(
        { clerkUserId }
      ).select('_id');

      if (userCreatedByConcurrentRequest) {
        req.userId = userCreatedByConcurrentRequest._id.toString()
        next()
        return;
      }

      //if we reach here, it means that the error was not about duplicate key, and the user was not found in the db, so this means the inputs are not valid and we should send a 409 error to the client
      res.status(409).json({
        code: "PROFILE_CONFLICT",
        message: "Your profile conflicts with an existing username.",
      })
      return;
    }

    req.userId = appUser._id.toString()
    next()

  }catch (error: unknown) {
    console.error("Failed to resolve the application user:", error);

    res.status(500).json({
      code: "USER_RESOLUTION_FAILED",
      message: "Could not load your application profile.",
    });
  }
}


export default resolveAppUserMiddleware;