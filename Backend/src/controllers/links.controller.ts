import type { Request, Response } from "express";
import mongoose from "mongoose";
import linksModel from "../models/links.models.js";
import contentModel from "../models/content.models.js";
import shareValidation from "../validations/share.validation.js";
import generateShareId from "../utils/generateShareHash.utils.js";

async function createShare(req: Request, res: Response) {
  //validate
  try {
    const parsedData = shareValidation.safeParse(req.body);
    if (!parsedData.success) {
      return res.status(400).json({
        message: "Invalid share configuration!",
      });
    }

    const { shareType, contentId } = parsedData.data;
    //branching business logic
    //content share
    if (shareType === "content") {
      //authorize
      const content = await contentModel.findOne({
        _id: contentId,
        userId: req.userId!,
      });

      if (!content) {
        return res.status(403).json({
          message: "Content not found or unauthorized",
        });
      }

      const existingLink = await linksModel.findOne({
        contentId: contentId!,
        shareType: "content",
      });

      if (existingLink) {
        return res.status(200).json({
          shareId: existingLink.shareId!, //!!!!!!!
        });
      }

      const shareId = generateShareId();
      // read the comment at the brain creation part
      try {
        const share = await linksModel.create({
          shareId,
          userId: req.userId!,
          shareType,
          contentId: new mongoose.Types.ObjectId(contentId!),
        });

        return res.status(201).json({
          shareId: share.shareId!,
        });
      } catch (err) {
        if (
          typeof err === "object" &&
          err !== null &&
          "code" in err &&
          err.code === 11000
        ) {
          const existingShare = await linksModel.findOne({
            contentId: contentId!,
            shareType: "content",
          });

          if (existingShare) {
            return res.status(200).json({
              shareId: existingShare.shareId!,
            });
          }
        }

        throw err;
      }
    }

    //brain
    //authorize user
    const existingLink = await linksModel.findOne({
      userId: req.userId!,
      shareType: "brain",
    });

    if (existingLink) {
      return res.status(200).json({
        shareId: existingLink.shareId!,
      });
    }

    const shareId = generateShareId();
    //we used try and catch one more time because:
    /* lets say  there are two requests Req A and Req B.
    they both are sent at the same time.
    without this try and catch:
    A:
    findOne → nothing
    create → SUCCESS

    B:
    findOne → nothing
    create → E11000

    notice E11000 is for duplicate key...this error is caught by outer catch which gives server down error...
    so at the request B the person might think the server is down when instead the id was created successfully and the next request was failed. so we want B to know that the link was already created. that is why we used inner try and catch
    */
    try {
      const share = await linksModel.create({
        shareId,
        userId: req.userId!,
        shareType,
      });

      return res.status(201).json({
        shareId: share.shareId!,
      });
    } catch (err) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        err.code === 11000
      ) {
        const existingShare = await linksModel.findOne({
          userId: req.userId!,
          shareType: "brain",
        });

        if (existingShare) {
          return res.status(200).json({
            shareId: existingShare.shareId!,
          });
        }
      }

      throw err;
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Server error",
    });
  }
}

async function listShares(req: Request, res: Response) {
  try {
    const userId = req.userId;

    if (
      typeof userId !== "string" ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const rawShareType = req.query.shareType;

    if (typeof rawShareType !== "string") {
      return res.status(400).json({
        message: "shareType must be either 'content' or 'brain'",
      });
    }

    const shareType = rawShareType.trim().toLowerCase();

    if (shareType !== "content" && shareType !== "brain") {
      return res.status(400).json({
        message: "shareType must be either 'content' or 'brain'",
      });
    }

    // The owner filter is required: users must never see another user's shares.
    // Sort by newest share first; _id is a deterministic tie-breaker.
    if (shareType === "brain") {
      const brainShares = await linksModel
        .find({
          userId,
          shareType: "brain",
        })
        .select("shareId shareType createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .lean();

      return res.status(200).json({
        message: "Shared links fetched successfully",
        shareType: "brain",
        shares: brainShares.map((share) => ({
          shareId: share.shareId,
          shareType: share.shareType,
          createdAt: share.createdAt,
        })),
      });
    }

    const contentShares = await linksModel
      .find({
        userId,
        shareType: "content",
      })
      .select("shareId shareType contentId createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    if (contentShares.length === 0) {
      return res.status(200).json({
        message: "Shared links fetched successfully",
        shareType: "content",
        shares: [],
      });
    }

    // Content shares should always have contentId, but handle malformed legacy
    // records without allowing the query to fail.
    const contentIds = contentShares
      .map((share) => share.contentId)
      .filter(
        (contentId): contentId is mongoose.Types.ObjectId =>
          Boolean(contentId),
      );

    // Restrict the lookup to this owner as a second ownership check. If a share
    // points at content that has since disappeared, we still return the share
    // row with content: null so the owner can see and delete the stale link.
    const contents = contentIds.length > 0
      ? await contentModel
        .find({
          _id: { $in: contentIds },
          userId,
        })
        .select("link type tags title description")
        .populate("tags", "title -_id")
        .lean()
      : [];

    const contentById = new Map<string, (typeof contents)[number]>();

    for (const content of contents) {
      contentById.set(String(content._id), content);
    }

    const shares = contentShares.map((share) => {
      const contentId = share.contentId ? String(share.contentId) : null;
      const content = contentId
        ? contentById.get(contentId) ?? null
        : null;

      return {
        shareId: share.shareId,
        shareType: share.shareType,
        contentId,
        createdAt: share.createdAt,
        content,
      };
    });

    return res.status(200).json({
      message: "Shared links fetched successfully",
      shareType: "content",
      shares,
    });
  } catch (error) {
    console.error("List shared links failed:", error);

    return res.status(500).json({
      message: "Failed to fetch shared links",
    });
  }
}


async function getSharedData(req: Request, res: Response) {
  try {
    const { shareId } = req.params; //req.params is the object


    if (
      typeof req.userId !== "string" ||
      !mongoose.Types.ObjectId.isValid(
        req.userId
      )
    ) {
      return res.status(401).json({
        message: "Unauthorized"
      });
    }

    if (typeof shareId !== "string" || !/^[a-f0-9]{32}$/i.test(shareId)) {
      return res.status(400).json({
        message: "Invalid share link",
      });
    }


    const share = await linksModel.findOne({
      shareId: shareId!,
    });

    if (!share) {
      return res.status(404).json({
        message: "Invalid share link",
      });
    }

    if (
      share.shareType === "content"
    ) {
      const content = await contentModel
        .findOne({
          _id: share.contentId!,
        })
        .select("link type tags title description")
        .populate("tags", "title -_id");

      if (!content) {
        return res.status(404).json({
          message: "Oops the content no longer exists",
        });
      }

      return res.status(200).json({
        content,
      });
    }

    const contents = await contentModel
      .find({
        userId: share.userId!,
      })
      .select("link type tags title description -_id")
      .populate("tags", "title -_id");

    // if (contents.length === 0) {
    //   return res.status(404).json({
    //     message: "Oops the brain no longer exists",
    //   });
    // }

    return res.status(200).json({
      contents,
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Server error",
    });
  }
}

async function deleteSharedData(req: Request, res: Response) {
  try {
    const { shareId } = req.params;

    if (
      typeof req.userId !== "string" ||
      !mongoose.Types.ObjectId.isValid(
        req.userId
      )
    ) {
      return res.status(401).json({
        message: "Unauthorized"
      });
    }

    if (typeof shareId !== "string" || !/^[a-f0-9]{32}$/i.test(shareId)) {
      return res.status(400).json({
        message: "Invalid share link",
      });
    }


    const deleteShare = await linksModel.findOneAndDelete({
      userId: req.userId!,
      shareId: shareId!,
    });

    if (!deleteShare) {
      return res.status(404).json({
        message: "Brain or content not found",
      });
    }

    res.status(200).json({
      message: "Share is disabled",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Server error",
    });
  }
}

export default { createShare, getSharedData, deleteSharedData, listShares };
