
import mongoose from "mongoose";

import {
    reminderStatuses,
    reminderEmailStatuses,
} from "../config/reminderTypes.config.js";

const reminderSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "users",
            required: true,
        },

        contentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "content",
            default: undefined,
        },

        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120,
        },

        note: {
            type: String,
            trim: true,
            maxlength: 1000,
        },

        reminderAt: {
            type: Date,
            required: true,
        },

        status: {
            type: String,
            enum: [...reminderStatuses],
            default: "scheduled",
            required: true,
        },

        emailStatus: {
            type: String,
            enum: [...reminderEmailStatuses],
            default: "pending",
            required: true,
        },

        sentAt: {
            type: Date,
        },

        failureReason: {
            type: String,
            trim: true,
            maxlength: 500,
        },

        emailAttempts: {
            type: Number,
            min: 0,
            default: 0,
        },

        // The idempotency key is a unique identifier provided by the client to ensure that retrying a request does not create duplicate reminders. It is used to detect and prevent duplicate reminder creation in case of network issues or client retries.
        idempotencyKey: {
            type: String,
            trim: true,
            maxlength: 100,
            select: false,
        },

       // The idempotency hash is a SHA-256 hash of the reminder's content.
       // It is used to detect changes in the reminder's content between retries.
        idempotencyHash: {
            type: String,
            match: /^[a-f0-9]{64}$/,
            select: false,
        },
    },
    {
        timestamps: true,

        // Mongoose's existing revision field is used for concurrency checks.
        versionKey: "__v",
    }
);

reminderSchema.index(
    { userId: 1, reminderAt: 1 },
    { name: "reminder_user_time" }
);

reminderSchema.index(
    { status: 1, reminderAt: 1 },
    { name: "reminder_status_time" }
);

reminderSchema.index(
    { emailStatus: 1, reminderAt: 1 },
    { name: "reminder_email_status_time" }
);

// The combination of userId and idempotencyKey must be unique to prevent duplicate reminders for the same user.
// The partialFilterExpression ensures that the uniqueness constraint only applies when an idempotencyKey is provided.
reminderSchema.index(
    { userId: 1, idempotencyKey: 1 },
    {
        unique: true,
        name: "reminder_user_idempotency_key_unique",
        partialFilterExpression: {
            idempotencyKey: { $type: "string" },
        },
    }
);

const reminderModel = mongoose.model("reminder", reminderSchema);

export default reminderModel;
