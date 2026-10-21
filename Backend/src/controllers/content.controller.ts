import { contentValidation } from "../validations/content.validations.js";
import contentModel from "../models/content.models.js";
import type { Request, Response } from "express";
import resolveTags from "../utils/resolveTags.utils.js";
import mongoose from 'mongoose';
import linksModel from "../models/links.models.js";
import { updateContentValidation } from "../validations/content.validations.js";


async function createContent(
  req: Request,
  res: Response
) {

  try {
    const parsedData =
      contentValidation.safeParse(req.body);


    if (!parsedData.success) {
      return res.status(400).json({
        message: "Invalid inputs",
      });
    }

    //Authentication middleware normally places userId on req.
    if (
      typeof req.userId !== "string" ||
      !mongoose.Types.ObjectId.isValid(req.userId)
    ) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const {
      link,
      type,
      title,
      tags,
      description,
      embedding,
    } = parsedData.data;

    /*
     resolveTags() already removes duplicates internally,
     but we also use the same unique tag list for tagTitles.
     tags      → [ObjectId(...), ObjectId(...)]
     tagTitles → ["react", "frontend"]
    */
    const uniqueTags = [
      ...new Set(tags)
    ];

    /*
     Create one MongoDB session for the entire logical
     create-content operation.
     Every DB operation that belongs to this transaction
     must receive this same session. This is really important
   */
    const session =
      await mongoose.startSession();

    try {
      //start transaction with this tags + content are atomic
      //the difference between .withTransaction() and .startTransaction() is that,.withTransaction is automatic all we have to do is throw an error inside it.
      session.startTransaction();//doubt about different way used in delete

      /*
       await controls ORDERING. We pause THIS async function here until resolveTags() has completed successfully.
       the DB operations in a transaction must have same session and Because the SAME session is passed in, the tag operations are also part of the transaction.
       */
      const tagsId =
        await resolveTags(
          uniqueTags,
          session
        );

      /*
       Create the content document but don't persist it outside the transaction.
       save({ session }) tells MongoDB: "This write belongs to the transaction above."
      */
      const content =
        new contentModel({
          link,
          type,
          title,
          tags: tagsId,
          tagTitles: uniqueTags,
          userId: req.userId,

          ...(description !== undefined
            ? { description }
            : {}),

          embedding,
        });

      await content.save({
        session,
      });

      //Both tag operations and content creation succeeded. Now make all transaction changes permanent.
      await session.commitTransaction();

      return res.status(201).json({
        message: "Posted content Successfully",
      });

    } catch (error) {

      /*
       If anything failed after startTransaction(), undo every database change made inside this transaction abortTransaction()
       */
      if (session.inTransaction()) {// in this transaction
        await session.abortTransaction();//rollback
      }

      if (
        isDuplicateContentError(error)
      ) {
        return res.status(409).json({
          message:
            "This content already exists for your account.",
        });
      }

      /*
       Do not expose internal database errors to the client.
       The technical error can still be logged server-side
       during real production deployment.
      */
      //doubt
      return res.status(500).json({
        message: "Server error",
      });

    } finally {
      /*
       * The session belongs to this operation.
       * Once the transaction is finished, release the session.
       */
      await session.endSession();
    }

  } catch (error) {
    return res.status(500).json({
      message: "Server error",
    });
  }
}

//doubt
//Was this duplicate caused by the content unique index?
/*
             error
               ↓
       Is it an object?
          /         \
        no           yes
        ↓             ↓
     false      Does code = 11000?
                     /      \
                   no        yes
                   ↓          ↓
                false    Is it OUR
                         content index?
                         /          \
                       yes           no
                       ↓              ↓
                     true      check index name
                                      ↓
                                  true/false
*/
function isDuplicateContentError(
  error: unknown//unkown? Because TypeScript does not assume that everything thrown is an Error.
): boolean {
  if (
    typeof error !== "object" ||      //typeof error !== "object" fails to catch null!
    error === null
  ) {
    return false;
  }

  //Tell TypeScript what properties we care about. this is type assertion. we are basically saying that the error obj could have these properties
  //This does NOT change the actual JavaScript object. error as {...} doesn't magically transform anything.It is only helping TypeScript understand what we're accessing.
  const dbError = error as {
    code?: unknown;
    keyPattern?: unknown;
    message?: unknown;
  };

  //MongoDB duplicate-key errors have: code 11000
  if (dbError.code !== 11000) {
    return false;
  }

  //MongoDB can tell us which fields caused the duplicate.
  //keyPattern = {userId: 1, link: 1, type: 1}
  //"Does this duplicate involve the fields from our content uniqueness rule?"
  if (
    typeof dbError.keyPattern === "object" &&
    dbError.keyPattern !== null
  ) {
    const keyPattern =
      dbError.keyPattern as Record<string, unknown>;

    /*
    Does this object contain a userId property?
    AND
    Does it contain a link property?
    AND
    Does it contain a type property?
    */
    const isContentIndex =
      "userId" in keyPattern &&
      "link" in keyPattern &&
      "type" in keyPattern;

    if (isContentIndex) {
      return true;
    }
  }

  //The fallback
  //depending on the MongoDB/Mongoose driver/error shape, keyPattern may not always be available in the form we expect.
  //So we have another way to identify our specific unique index: index name
  return (
    typeof dbError.message === "string" &&
    dbError.message.includes(//"Does the error message contain this exact index name?"
      "brainzen_content_user_link_type_unique"
    )
  );
}

//whose content should this route return? if its for the current user proceed(Authorization)
async function getContent(req: Request, res: Response) {
  try {
    const content = await contentModel
      .find({
        userId: req.userId!,
      })
      // Newest first; _id provides a deterministic tie-breaker for equal timestamps.
      .sort({ createdAt: -1, _id: -1 })
      .populate("tags", "title")
      .populate("userId", "username");
    res.status(200).json({
      message: "fetched Successfully",
      content,
    });
  } catch (err) {
    return res.status(500).json({
      message: "server is down",
    });
  }
}


async function updateContent(req: Request, res: Response) {
  try {
    const parsedData = updateContentValidation.safeParse(req.body);

    if (!parsedData.success) {
      return res.status(400).json({
        message: "Invalid inputs"
      });
    }

    const updateData = parsedData.data;

    const {
      link,
      type,
      title,
      description,
      tags,
      embedding,
      version
    } = updateData;

    const { id } = req.params;

    if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid content id"
      });
    }

    const userId = req.userId!;

    const content = await contentModel
      .findOne({
        _id: id,
        userId
      })

    if (!content) {
      return res.status(404).json({
        message: "Content not found"
      });
    }



    //final* used to store the updated or previous data. so we still dont know whether it changed or not..we just have a store value
    const finalLink = updateData.link ?? content.link;
    const finalType = updateData.type ?? content.type;
    const finalTitle = updateData.title ?? content.title;
    const finalDescription =
      Object.prototype.hasOwnProperty.call(updateData, "description")
        ? updateData.description
        : content.description
    const tagsWereUpdated =
      Object.prototype.hasOwnProperty.call(updateData, "tags");
    let finalTags = content.tags;
    let finalTagTitles = content.tagTitles ?? [];
    if (tagsWereUpdated) {
      finalTags = await resolveTags(updateData.tags!);
      finalTagTitles = updateData.tags!
    }

    //used to check semantic changes
    const descriptionChanged = finalDescription !== content.description
    const titleChanged = finalTitle !== content.title
    const tagsChanged = tagsWereUpdated &&
      JSON.stringify(finalTags.map(tag => tag.toString()).sort()) !==
      JSON.stringify(content.tags.map(tag => tag.toString()).sort())

    const semanticChanged =
      titleChanged ||
      descriptionChanged ||
      tagsChanged

    if (semanticChanged && embedding === undefined) {
      return res.status(400).json({
        message: "Embedding is required when semantic content changes"
      });
    }

    const setData: Record<string, unknown> = {
      link: finalLink,
      type: finalType,
      title: finalTitle,
      description: finalDescription,
      tags: finalTags
    }

    if (tagsWereUpdated) {
      setData.tagTitles = finalTagTitles;
    }

    if (semanticChanged) {
      setData.embedding = embedding
    }

    const updateOperations = {
      $set: setData,
      $inc: {
        version: 1
      }
    }

    const updatedContent = await contentModel.findOneAndUpdate(
      {
        _id: id,
        userId,
        // Optimistic concurrency check
        version
      },
      updateOperations,
      {
        returnDocument: "after",
        runValidators: true
      }
    );

    if (!updatedContent) {
      const existingContent = await contentModel.exists({
        _id: id,
        userId: req.userId!,
      });
      if (existingContent) {
        return res.status(409).json({
          message:
            "Content was modified by another request. Please refresh and try again."
        });
      }
      return res.status(404).json({
        message: "Content not found",
      });
    }

    return res.status(200).json({
      message: "Content updated successfully",
      version: updatedContent.version
    });

  } catch (error) {
    if (isDuplicateContentError(error)) {
      return res.status(409).json({
        message: "This content already exists for your account.",
      });
    }

    return res.status(500).json({
      message: "Server Down",
    });
  }
}


//who has the ownership? if the current user has the ownership then delete it(Authorization)
async function deleteContent(req: Request, res: Response) {
  //you must initialize a database session:
  const session = await mongoose.startSession();
  //With a transaction, both operations are linked together. If any step fails or throws an error, the database automatically rolls back everything it did, acting as if nothing happened at all. If both succeed, it permanently saves (commits) both changes together.

  try {
    const { id } = req.params;

    if (
      typeof id !== "string" ||
      !mongoose.Types.ObjectId.isValid(id)
    ) {
      return res.status(400).json({
        message: "Invalid Content ID"
      });
    }

    const userId = req.userId!;

    let deletedContent = null;


    //We use session.withTransaction(...) to wrap the code block that needs to be atomic. If an error is thrown inside this block, MongoDB automatically aborts the transaction:
    //we are saying:"Here are all the operations that belong to this transaction. You manage the transaction lifecycle around them."
    //Hence we dont have to manually use session.startTransaction(),session.commitTransaction(), session.abortTransaction() or content.save({session})
    await session.withTransaction(async () => {

      //For database queries to be part of the transaction block, you must explicitly pass { session } into their options object
      deletedContent = await contentModel.findOneAndDelete(
        {
          _id: id,
          userId
        },
        { session }
      );

      //Even though "content not found" isn't a MongoDB failure, we intentionally turn it into an error so withTransaction() knows: Do NOT commit this transaction.
      if (!deletedContent) {
        throw new Error("CONTENT_NOT_FOUND");
      }
      //deleteOne() does not throw an error or return null if it finds nothing. It simply finishes quietly with a deletedCount: 0
      await linksModel.deleteOne(
        {
          contentId: deletedContent._id,
          shareType: "content"
        },
        { session }
      );
    });

    return res.status(200).json({
      message: "Content has been deleted successfully!"
    });

  } catch (error) {

    if (
      error instanceof Error &&
      error.message === "CONTENT_NOT_FOUND"
    ) {
      return res.status(404).json({
        message: "Content not found"
      });
    }

    return res.status(500).json({
      message: "Server is error"
    });

  } finally {
    //deleteOne() does not throw an error or return null if it finds nothing. It simply finishes quietly with a deletedCount: 0
    await session.endSession();
  }
}


async function getContentById(
  req: Request,
  res: Response
) {
  try {
    const { id } = req.params;

    if (
      typeof id !== "string" ||
      !mongoose.Types.ObjectId.isValid(id)
    ) {
      return res.status(400).json({
        message: "Invalid content ID",
      });
    }

    if (
      typeof req.userId !== "string" ||
      !mongoose.Types.ObjectId.isValid(req.userId)
    ) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const userId = req.userId;

    const content = await contentModel
      .findOne({
        _id: id,
        userId,
      })
      .select(
        "_id link type title description tagTitles version createdAt updatedAt"
      );

    if (!content) {
      return res.status(404).json({
        message: "Content not found",
      });
    }

    return res.status(200).json({
      message: "Content fetched successfully",
      content: {
        _id: content._id,
        link: content.link,
        type: content.type,
        title: content.title,
        ...(content.description !== undefined
          ? { description: content.description }
          : {}),
        tags: content.tagTitles,
        version: content.version,
        createdAt: content.createdAt,
        updatedAt: content.updatedAt,
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: "Server error",
    });
  }
}

export default { createContent, getContent, getContentById, deleteContent, updateContent };
