//Old middleware: reads your custom cookie and calls jwt.verify().
//New middleware: obtains Clerk's authentication state(checks whether user is logged in or out) with getAuth(req), rejects requests without a valid Clerk session, and stores the verified Clerk ID in req.clerkUserId.

// 1. Clerk's global middleware (clerkMiddleware) runs first on the Express server. It inspects the incoming request, verifies the user's Clerk token, and  attaches the authentication state to the request.
// 2. This authMiddleware acts as a route guard. It calls getAuth(req) to safely read that attached state. If the user isn't logged in (!auth.userId), it blocks them with a 401 Unauthorized error. If they are valid, it lets them pass.


// import jwt from 'jsonwebtoken'
// import express from 'express'
import {getAuth} from '@clerk/express'
import type { Request, Response, NextFunction } from 'express'

export function authMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    //It inspects the incoming HTTP request (req), extracts the Clerk session token, verifies it, and returns an object containing the authentication status and user details.
    //So the auth constant stores an object containing the result of that session check. It includes properties like: userid(UNIQUE clerk str id of logged in user):user_wrfn..(format), sessionId(UNIQUE id of active session), isAuthenticated(a boolean that indicates whether a valid session was found or not)
    const auth = getAuth(req)
    //That is the intended architecture. Clerk's documentation confirms that clerkMiddleware() reads session JWTs from request cookies and headers, and getAuth(req) retrieves the resulting authentication state.

    //checking !auth.sessionId is redundant because Clerk's session architecture guarantees that if a valid userId exists, an active session (sessionId) must exist.
    if( !auth.isAuthenticated || 
        !auth.userId
    ){
        res.status(401).json({
            code: "UNAUTHENTICATED",
            message: "A valid clerk session is required"
        })

        return
    }

    req.clerkUserId = auth.userId!

    next();
}

export default authMiddleware