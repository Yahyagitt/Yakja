//Finds and processes due reminders

import reminderModel from "../models/reminder.models.js";
import userModel from "../models/user.models.js";
import { sendEmail } from "./email.service.js";

//Sets a strict failure limit. The system will try up to 5 times total before giving up permanently.
const MAX_ATTEMPTS = 5;
// process a maximum of 20 reminders total across the entire database.
//This ensures that if one user creates 500 reminders, they won't monopolize the server and block every other user from getting their emails!
//External services like Resend have strict rules about how fast you can throw emails at them this is called API rate limiting. If you exceed the limit, Resend will reject your requests and you won't be able to send any more emails for a while. By limiting the number of reminders processed in one batch, we reduce the risk of hitting that limit.
const BATCH_SIZE = 20;
//Controls the cooldown period before trying a failed email again. this prevents hammering the server every second.
const RETRY_DELAY_MS = 5 * 60 * 1000;
//Acts as a safety rescue timer for crashes. If a reminder has been stuck in the 'sending' state for more than 10 minutes, assume the server crashed while working on it, reset it, and let another worker safely pick it up
const STALE_SENDING_MS = 10 * 60 * 1000;

interface ClerkEmailAddress {
    id: string;
    email_address: string;
    verification?: {
        status?: string;
    } | null;
}

interface ClerkUserResponse {
    primary_email_address_id?: string | null;
    email_addresses?: ClerkEmailAddress[];
}

interface AppUserForEmail {
    clerkUserId?: string;
}

interface ReminderForEmail {
    _id: unknown;
    userId: unknown;
    title: string;
    note?: string;
    reminderAt: Date;
    emailAttempts: number;
}

interface WorkerResult {
    processed: number;
    sent: number;
    failed: number;
}

function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
        const entities: Record<string, string> = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
        };

        return entities[character] ?? character;
    });
}

async function getVerifiedClerkEmail(
    clerkUserId: string,
): Promise<string> {
    const secretKey = process.env.CLERK_SECRET_KEY;

    if (!secretKey) {
        throw new Error("CLERK_SECRET_KEY is not configured");
    }

    const response = await fetch(
        `https://api.clerk.com/v1/users/${encodeURIComponent(clerkUserId)}`,
        {
            headers: {
                Authorization: `Bearer ${secretKey}`,
                "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(15_000),
        },
    );

    if (!response.ok) {
        throw new Error(
            `Clerk user lookup failed with HTTP ${response.status}`,
        );
    }

    const clerkUser =
        (await response.json()) as ClerkUserResponse;

    const emailAddresses = clerkUser.email_addresses ?? [];

    const primaryEmail = emailAddresses.find(
        (email) =>
            email.id === clerkUser.primary_email_address_id,
    );

    const verifiedEmail =
        primaryEmail?.verification?.status === "verified"
            ? primaryEmail
            : emailAddresses.find(
                (email) =>
                    email.verification?.status === "verified",
            );

    if (!verifiedEmail?.email_address) {
        throw new Error(
            "The user has no verified email address in Clerk",
        );
    }

    return verifiedEmail.email_address;
}

async function getRecipientEmail(
    reminder: ReminderForEmail,
): Promise<string> {
    /*
     * The reminder's userId is the MongoDB user ID, not the Clerk ID.
     * Resolve the MongoDB user first, then ask Clerk for the verified email.
     */
    const appUser = (await userModel
        .findById(reminder.userId)
        .select("clerkUserId")
        .lean()) as AppUserForEmail | null;

    if (!appUser?.clerkUserId) {
        throw new Error(
            "The reminder owner has no mapped Clerk user ID",
        );
    }

    return getVerifiedClerkEmail(appUser.clerkUserId);
}

async function claimNextDueReminder() {
    const now = new Date();

    const retryBefore = new Date(
        now.getTime() - RETRY_DELAY_MS,
    );

    const staleBefore = new Date(
        now.getTime() - STALE_SENDING_MS,
    );

    /*
     * findOneAndUpdate claims a reminder in one database operation.
     * This reduces the chance of two overlapping workers sending it twice.
     */
    return reminderModel.findOneAndUpdate(
        {
            status: {
                $in: ["scheduled", "due"],
            },
            reminderAt: {
                $lte: now,
            },
            emailAttempts: {
                $lt: MAX_ATTEMPTS,
            },
            $or: [
                {
                    emailStatus: "pending",
                },
                {
                    emailStatus: "failed",
                    updatedAt: {
                        $lte: retryBefore,
                    },
                },
                {
                    emailStatus: "sending",
                    updatedAt: {
                        $lte: staleBefore,
                    },
                },
            ],
        },
        {
            $set: {
                status: "due",
                emailStatus: "sending",
            },
            $inc: {
                emailAttempts: 1,
                __v: 1,
            },
            $unset: {
                failureReason: 1,
            },
        },
        {
            sort: {
                reminderAt: 1,
            },
            returnDocument: "after",
        },
    );
}

async function processClaimedReminder(
    reminder: ReminderForEmail,
): Promise<boolean> {
    try {
        /*
         * Recheck that the reminder is still active after claiming it.
         * A completed or cancelled reminder must not be sent.
         */
        const stillActive = await reminderModel.exists({
            _id: reminder._id,
            status: {
                $in: ["scheduled", "due"],
            },
            reminderAt: {
                $lte: new Date(),
            },
            emailStatus: "sending",
        });

        if (!stillActive) {
            // The reminder changed after it was claimed, so it must not be emailed.
            // Release the sending state without changing the reminder's lifecycle.
            await reminderModel.updateOne(
                {
                    _id: reminder._id,
                    emailStatus: "sending",
                },
                {
                    $set: {
                        emailStatus: "pending",
                    },
                    $unset: {
                        failureReason: 1,
                    },
                    $inc: {
                        __v: 1,
                    },
                },
            );

            return false;
        }

        const recipient = await getRecipientEmail(reminder);

        const title = escapeHtml(reminder.title);
        const note = escapeHtml(reminder.note ?? "");
        const readableDate = new Date(
            reminder.reminderAt,
        ).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Kolkata",
        });

        const appUrl = process.env.FRONTEND_URL;

        const text = [
            `Reminder: ${reminder.title}`,
            `Scheduled for: ${readableDate}`,
            reminder.note ? `Details: ${reminder.note}` : "",
            appUrl ? `Open Yakja: ${appUrl}` : "",
        ]
            .filter(Boolean)
            .join("\n\n");

        const html = `
            <div style="font-family:Arial,sans-serif;line-height:1.6">
                <h2>Your Yakja reminder</h2>
                <p><strong>${title}</strong></p>
                <p>Scheduled for: ${escapeHtml(readableDate)}</p>
                ${note
                ? `<p>${note}</p>`
                : ""
            }
                ${appUrl
                ? `<p><a href="${escapeHtml(appUrl)}">Open Yakja</a></p>`
                : ""
            }
                <p style="color:#666;font-size:12px">
                    You received this email because a reminder was
                    scheduled in Yakja.
                </p>
            </div>
        `;

        await sendEmail({
            to: recipient,
            subject: `Yakja reminder: ${reminder.title}`,
            text,
            html,
            idempotencyKey:
                `yakja-reminder-${String(reminder._id)}-${new Date(reminder.reminderAt).getTime()}`,
        });

        await reminderModel.updateOne(
            {
                _id: reminder._id,
                emailStatus: "sending",
            },
            {
                $set: {
                    emailStatus: "sent",
                    sentAt: new Date(),
                },
                $unset: {
                    failureReason: 1,
                },
                $inc: {
                    __v: 1,
                },
            },
        );

        return true;
    } catch (error: unknown) {
        const reason =
            error instanceof Error
                ? error.message
                : "Unknown email delivery failure";

        console.error(
            "Reminder email delivery failed:",
            String(reminder._id),
            reason,
        );

        await reminderModel.updateOne(
            {
                _id: reminder._id,
                emailStatus: "sending",
            },
            {
                $set: {
                    emailStatus: "failed",
                    failureReason: reason.slice(0, 500),
                },
                $inc: {
                    __v: 1,
                },
            },
        );

        return false;
    }
}

export async function processDueReminderEmails(): Promise<WorkerResult> {
    const result: WorkerResult = {
        processed: 0,
        sent: 0,
        failed: 0,
    };

    const staleAttemptCutoff = new Date(
        Date.now() - STALE_SENDING_MS,
    );

    await reminderModel.updateMany(
        {
            status: {
                $in: ["scheduled", "due"],
            },
            emailStatus: "sending",
            updatedAt: {
                $lte: staleAttemptCutoff,
            },
            emailAttempts: {
                $gte: MAX_ATTEMPTS,
            },
        },
        {
            $set: {
                emailStatus: "failed",
                failureReason:
                    "Email worker stopped after the maximum number of attempts.",
            },
            $inc: {
                __v: 1,
            },
        },
    );

    for (let i = 0; i < BATCH_SIZE; i += 1) {
        const reminder = await claimNextDueReminder();

        if (!reminder) {
            break;
        }

        result.processed += 1;

        const sent = await processClaimedReminder(
            reminder as unknown as ReminderForEmail,
        );

        if (sent) {
            result.sent += 1;
        } else {
            result.failed += 1;
        }
    }

    return result;
}