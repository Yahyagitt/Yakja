
import type { Request, Response } from "express";

import mongoose from "mongoose";
import { createHash } from "node:crypto";

import reminderModel from "../models/reminder.models.js";

import contentModel from "../models/content.models.js";

import {
    createReminderValidation,
    updateReminderValidation,
    reminderActionValidation,
} from "../validations/reminder.validation.js";

import { activeReminderStatuses } from "../config/reminderTypes.config.js";

const ACTIVE_STATUSES = [...activeReminderStatuses] as const;

type CreateReminderData = {
    title: string;
    note?: string;
    reminderAt: Date;
    contentId?: string;
    idempotencyKey: string;
};

//supports the getUserId function to extract the userId from the request object. It checks if the userId is a valid string and a valid MongoDB ObjectId. If not, it returns null, indicating that the user is not authenticated or the userId is invalid.
function getUserId(req: Request): string | null {
    if (
        typeof req.userId !== "string" ||
        !mongoose.Types.ObjectId.isValid(req.userId)
    ) {
        return null;
    }

    return req.userId;
}

function isValidReminderId(id: string): boolean {
    return mongoose.Types.ObjectId.isValid(id);
}

//_v is a version key that Mongoose uses to track the version of a document. It is automatically incremented by Mongoose whenever a document is updated. This allows for optimistic concurrency control, where you can check if the version of the document you are trying to update matches the current version in the database. If they don't match, it means another process has modified the document since you last read it, and your update may be based on stale data.
function getExpectedVersionFilter(expectedVersion: number) {
    if (expectedVersion === 0) {
        return {
            $or: [
                { __v: 0 },
                { __v: { $exists: false } },
            ],
        };
    }

    return { __v: expectedVersion };
}

//idempotencyKey and idempotencyHash are used to prevent duplicate reminders from being created when a client retries a request. The idempotencyKey is a unique identifier provided by the client, while the idempotencyHash is a SHA-256 hash of the reminder creation request. If a retry request with the same idempotency key is identical to the original request, the server will return the existing reminder instead of creating a new one.
function sanitizeReminder<T>(value: T): T {
    if (value === null || typeof value !== "object") {
        return value;
    }

    const candidate = value as {
        toObject?: () => Record<string, unknown>;
    };

    const plain =
        typeof candidate.toObject === "function"
            ? candidate.toObject()
            : { ...(value as Record<string, unknown>) };

    delete plain.idempotencyKey;
    delete plain.idempotencyHash;

    return plain as T;
}

function isDuplicateKeyError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: unknown }).code === 11000
    );
}

//returns a SHA-256 hash of the stable JSON representation of the reminder creation request. This hash is used to detect if a retry request with the same idempotency key is identical to the original request, preventing duplicate reminders from being created.
function hashCreateRequest(data: CreateReminderData): string {
    const stablePayload = {
        title: data.title,
        note: data.note ?? null,
        reminderAt: data.reminderAt.toISOString(),
        contentId: data.contentId ?? null,
    };

    return createHash("sha256")
        .update(JSON.stringify(stablePayload))
        .digest("hex");
}

//Handle a retry before validating linked content again. A previously successful request should not create another reminder simply because the client did not receive the original response.
async function respondToExistingCreate(
    res: Response,
    userId: string,
    idempotencyKey: string,
    requestHash: string
): Promise<Response | null> {
    const existingReminder = await reminderModel
        .findOne({
            userId,
            idempotencyKey,
        })
        .select("+idempotencyHash");

    if (!existingReminder) {
        return null;
    }

    if (existingReminder.idempotencyHash !== requestHash) {
        return res.status(409).json({
            message:
                "This idempotency key was already used for a different reminder request.",
        });
    }

    return res.status(200).json({
        message: "Reminder creation request was already processed",
        reminder: sanitizeReminder(existingReminder),
    });
}

//Handle a conflict when a reminder has changed since the client loaded it. This can happen when another device or browser tab modifies the same reminder, or when the email worker claims it for sending.
async function respondToReminderConflict(
    res: Response,
    userId: string,
    reminderId: string
): Promise<Response> {
    const currentReminder = await reminderModel
        .findOne({
            _id: reminderId,
            userId,
        })
        .select("status emailStatus __v")
        .lean();

    if (!currentReminder) {
        return res.status(404).json({
            message: "Reminder not found",
        });
    }

    if (currentReminder.emailStatus === "sending") {
        return res.status(409).json({
            message:
                "Reminder email is currently being processed. Refresh and try again shortly.",
        });
    }

    if (
        !ACTIVE_STATUSES.includes(
            currentReminder.status as (typeof ACTIVE_STATUSES)[number]
        )
    ) {
        return res.status(409).json({
            message:
                "This reminder is no longer active. Refresh the reminder list.",
        });
    }

    return res.status(409).json({
        message:
            "Reminder changed since you loaded it. Refresh and retry your action.",
    });
}

async function createReminder(req: Request, res: Response) {
    try {
        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                message: "Unauthorized",
            });
        }

        const parsedData = createReminderValidation.safeParse(req.body);

        if (!parsedData.success) {
            return res.status(400).json({
                message: "Invalid reminder input",
                errors: parsedData.error.issues.map(
                    (issue) => issue.message
                ),
            });
        }

        const {
            title,
            note,
            reminderAt,
            contentId,
            idempotencyKey,
        } = parsedData.data;

        

        const requestData: CreateReminderData = {
            title,
            ...(note !== undefined ? { note } : {}),
            reminderAt,
            ...(contentId ? { contentId } : {}),
            idempotencyKey,
        };

        const requestHash = hashCreateRequest(requestData);

        /*
         * Handle a retry before validating linked content again.
         * A previously successful request should not create another reminder
         * simply because the client did not receive the original response.
         */
        const priorResponse = await respondToExistingCreate(
            res,
            userId,
            idempotencyKey,
            requestHash
        );

        if (priorResponse) {
            return priorResponse;
        }

        if (reminderAt.getTime() <= Date.now()) {
            return res.status(400).json({
                message: "Reminder time must be in the future",
            });
        }

        // A linked resource must belong to the current user.
        if (contentId) {
            const content = await contentModel.findOne({
                _id: contentId,
                userId,
            }).select("_id");

            if (!content) {
                return res.status(404).json({
                    message: "Linked content not found",
                });
            }
        }

        // Check the future-time rule again after the database lookup.
        if (reminderAt.getTime() <= Date.now()) {
            return res.status(400).json({
                message: "Reminder time must still be in the future",
            });
        }

        /*
         * The pre-check above alone cannot prevent two concurrent POST
         * requests from creating the same logical request. The unique
         * database index is the final safeguard; a duplicate-key loser
         * retrieves the winner's result instead of creating a second record.
         */
        try {
            const reminder = await reminderModel.create({
                userId,
                ...(contentId ? { contentId } : {}),
                title,
                ...(note !== undefined ? { note } : {}),//if user submits an empty string "", a check like note ? would evaluate to false and skip saving the note, treating it as if it were missing.
                reminderAt,
                status: "scheduled",
                emailStatus: "pending",
                idempotencyKey,
                idempotencyHash: requestHash,
            });

            return res.status(201).json({
                message: "Reminder created successfully",
                reminder: sanitizeReminder(reminder),
            });
        } catch (error) {
            if (isDuplicateKeyError(error)) {
                const duplicateResponse = await respondToExistingCreate(
                    res,
                    userId,
                    idempotencyKey,
                    requestHash
                );

                if (duplicateResponse) {
                    return duplicateResponse;
                }
            }

            throw error;
        }
    } catch (error) {
        console.error("Create reminder failed:", error);

        return res.status(500).json({
            message: "Failed to create reminder",
        });
    }
}


// When the user opens the app, overdue scheduled reminders are marked as due so the frontend can display notifications.

//This method identifies overdue reminders when the handler runs.
async function getReminders(req: Request, res: Response) {
    try {
        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                message: "Unauthorized",
            });
        }

        const now = new Date();

        await reminderModel.updateMany(
            {
                userId,
                status: "scheduled",
                reminderAt: { $lte: now },//checks if the scheduled time has arrived or already passed compared to the current timestamp
            },
            {
                $set: {
                    status: "due",
                },
                $inc: {
                    __v: 1,
                },
            }
        );

        /*
         * Only documents still scheduled and overdue are changed.
         * Repeated or overlapping fetches will not repeatedly transition
         * a document after its status has become due.
         *
         * Incrementing __v means a concurrently opened edit form based on
         * the previous revision cannot silently overwrite this transition.
         */

        const reminders = await reminderModel
            .find({
                userId,
                status: {
                    $in: ACTIVE_STATUSES,//filters out completed or cancelled reminders so they don't clutter the active list.
                },
            })
            .select("-idempotencyKey -idempotencyHash")
            .sort({
                reminderAt: 1,//ascending order -> soonest or most overdue reminders appear at the top of the list.
                _id: 1,//Provides a consistent order if multiple reminders have the same scheduled time.
            })
            .lean();//.lean() (Plain JavaScript Objects - POJOs): It returns raw, standard JSON-like JavaScript objects ({ title: "Meeting", status: "scheduled" }). getReminders controller, we are just reading data to send it straight to the frontend as a JSON response. we don't need to modify and re-save those specific document instances right there, so .lean() makes the read operation blazing fast!

        return res.status(200).json({
            message: "Reminders fetched successfully",
            reminders,
        });
    } catch (error) {
        console.error("Get reminders failed:", error);

        return res.status(500).json({
            message: "Failed to fetch reminders",
        });
    }
}


async function updateReminder(req: Request, res: Response) {
    try {
        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                message: "Unauthorized",
            });
        }

        const { id } = req.params;

        if (typeof id !== "string" || !isValidReminderId(id)) {
            return res.status(400).json({
                message: "Invalid reminder ID",
            });
        }

        const parsedData = updateReminderValidation.safeParse(req.body);

        if (!parsedData.success) {
            return res.status(400).json({
                message: "Invalid reminder update",
                errors: parsedData.error.issues.map(
                    (issue) => issue.message
                ),
            });
        }

        const {
            expectedVersion,
            ...updateData
        } = parsedData.data;

        if (
            updateData.reminderAt &&
            updateData.reminderAt.getTime() <= Date.now()
        ) {
            return res.status(400).json({
                message: "Reminder time must be in the future",
            });
        }

        // Find the reminder belonging to the current user and confirm that it is active.
        const existingReminder = await reminderModel.findOne({
            _id: id,
            userId,
            status: { $in: ACTIVE_STATUSES },
        });

        if (!existingReminder) {
            const ownedReminder = await reminderModel.exists({
                _id: id,
                userId,
            });

            if (ownedReminder) {
                return res.status(409).json({
                    message:
                        "Reminder is no longer active. Refresh the reminder list.",
                });
            }

            return res.status(404).json({
                message: "Active reminder not found",
            });
        }

        /*
         * The expected version must come from the reminder loaded by the
         * client, not from this fresh database read. Otherwise a stale edit
         * could read the newest revision here and overwrite it later.
         */
        if ((existingReminder.__v ?? 0) !== expectedVersion) {
            return res.status(409).json({
                message:
                    "Reminder changed since you opened it. Refresh and retry.",
            });
        }

        /*
         * The future Step 8 worker will atomically claim an email by setting
         * emailStatus to "sending" and incrementing __v. Do not change the
         * reminder while that delivery is in progress.
         */
        if (existingReminder.emailStatus === "sending") {
            return res.status(409).json({
                message:
                    "Reminder email is currently being processed. Try again shortly.",
            });
        }

        // A new linked resource must belong to the current user.

        //Validate ownership of linked content if the request changes contentId.
        if (updateData.contentId) {
            const content = await contentModel.findOne({
                _id: updateData.contentId,
                userId,
            }).select("_id");

            if (!content) {
                return res.status(404).json({
                    message: "Linked content not found",
                });
            }
        }

        const setFields: Record<string, unknown> = {
            ...updateData,
        };

        const updateOperation: {
            $set: Record<string, unknown>;
            $unset?: Record<string, 1>;//The $unset operator is used to remove fields from a document in MongoDB. In this case, it is defined as an optional property in the updateOperation object. If certain conditions are met (like rescheduling a reminder), the $unset operator will be used to remove specific fields (sentAt and failureReason) from the reminder document. The type Record<string, 1> indicates that the keys are strings and the values are of type 1, which is a convention in MongoDB to indicate that the field should be removed.
            $inc: { __v: number };
        } = {//use Anytime you want to change a value of a field in a document, you can use the $set operator. It allows you to specify the fields you want to change and their new values. If the field doesn't exist yet, $set will create it with the specified value.
            $set: setFields,
            //It wraps your fields inside MongoDB's required $set wrapper so MongoDB knows you want to update them.
            $inc: {
                __v: 1,
            },
        };

        // Rescheduling a due reminder makes it scheduled again.

        // Email delivery state is reset because this is a new schedule.
        const isRescheduling =
            updateData.reminderAt !== undefined &&
            updateData.reminderAt.getTime() !==
                existingReminder.reminderAt.getTime();

        if (isRescheduling) {
            updateOperation.$set.status = "scheduled";
            updateOperation.$set.emailStatus = "pending";
            updateOperation.$set.emailAttempts = 0;

            updateOperation.$unset = {
                sentAt: 1,
                failureReason: 1,
            };
        }

        // Recheck the future-time rule after earlier database operations.
        if (
            updateData.reminderAt &&
            updateData.reminderAt.getTime() <= Date.now()
        ) {
            return res.status(400).json({
                message: "Reminder time must still be in the future",
            });
        }

        const updatedReminder = await reminderModel.findOneAndUpdate(
            {
                _id: id,
                userId,
                status: { $in: ACTIVE_STATUSES },
                emailStatus: { $ne: "sending" },
                ...getExpectedVersionFilter(expectedVersion),
            },
            updateOperation,
            {
                returnDocument: "after",
                runValidators: true,
            }
        );

        if (!updatedReminder) {
            /*
             * Another operation may have changed the revision, completed
             * or cancelled the reminder, or claimed its email after our
             * first read. The stale write is rejected rather than applied.
             */
            return await respondToReminderConflict(res, userId, id);
        }

        return res.status(200).json({
            message: "Reminder updated successfully",
            reminder: sanitizeReminder(updatedReminder),
        });
    } catch (error) {
        console.error("Update reminder failed:", error);

        return res.status(500).json({
            message: "Failed to update reminder",
        });
    }
}


async function removeReminder(
    req: Request,
    res: Response,
    successMessage: string,
): Promise<Response> {
    try {
        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                message: "Unauthorized",
            });
        }

        const { id } = req.params;

        if (typeof id !== "string" || !isValidReminderId(id)) {
            return res.status(400).json({
                message: "Invalid reminder ID",
            });
        }

        const parsedData = reminderActionValidation.safeParse(req.body);

        if (!parsedData.success) {
            return res.status(400).json({
                message: "A valid expectedVersion is required",
            });
        }

        const { expectedVersion } = parsedData.data;

        /*
         * Do not perform a separate find followed by delete.
         *
         * MongoDB checks all of these conditions and removes the
         * matching document as one atomic operation:
         * - the reminder ID is correct;
         * - the reminder belongs to the current user;
         * - the reminder is active;
         * - the email worker is not currently sending it;
         * - the expected document revision is still current.
         */
        const deletedReminder = await reminderModel.findOneAndDelete({
            _id: id,
            userId,
            status: { $in: ACTIVE_STATUSES },
            emailStatus: { $ne: "sending" },
            ...getExpectedVersionFilter(expectedVersion),
        });

        if (!deletedReminder) {
            /*
             * Distinguishes a missing reminder, an email currently
             * being processed, and a stale revision without exposing
             * another user's reminder.
             */
            return await respondToReminderConflict(res, userId, id);
        }

        return res.status(200).json({
            message: successMessage,
        });
    } catch (error) {
        console.error("Remove reminder failed:", error);

        return res.status(500).json({
            message: "Failed to remove reminder",
        });
    }
}


async function deleteReminder(req: Request, res: Response) {
    return removeReminder(
        req,
        res,
        "Reminder removed successfully",
    );
}


async function completeReminder(req: Request, res: Response) {
    return removeReminder(
        req,
        res,
        "Reminder marked as done and removed",
    );
}

async function cancelReminder(req: Request, res: Response) {
    return removeReminder(
        req,
        res,
        "Reminder cancelled and removed",
    );
}

export default {
    createReminder,
    getReminders,
    updateReminder,
    deleteReminder,
    completeReminder,
    cancelReminder,
};
