
import { z } from "zod";

const objectIdSchema = z
    .string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid MongoDB ID");

const reminderDateSchema = z
    .string()
    .refine(
        (value) =>
            !Number.isNaN(Date.parse(value)) &&
            /(?:Z|[+-]\d{2}:\d{2})$/i.test(value),
        {
            message: "A valid date and timezone are required",
        }
    )
    .transform((value) => new Date(value));

const expectedVersionSchema = z
    .number()
    .int()
    .min(0, "Invalid reminder revision");

// The idempotency key is a unique identifier provided by the client to ensure that retrying a request does not create duplicate reminders. It is used to detect and prevent duplicate reminder creation in case of network issues or client retries.
// The idempotency key must be a string between 16 and 100 characters long, and it is trimmed of whitespace. This validation ensures that the key is valid and can be used to identify a specific request for creating a reminder.
const idempotencyKeySchema = z
    .string()
    .trim()
    .min(16, "Invalid idempotency key")
    .max(100, "Invalid idempotency key");

export const createReminderValidation = z.object({
    title: z.string().trim().min(1).max(120),
    note: z.string().trim().max(1000).optional(),
    reminderAt: reminderDateSchema,
    contentId: objectIdSchema.optional(),
    idempotencyKey: idempotencyKeySchema,
});

export const updateReminderValidation = z
    .object({
        expectedVersion: expectedVersionSchema,
        title: z.string().trim().min(1).max(120).optional(),
        note: z.string().trim().max(1000).optional(),
        reminderAt: reminderDateSchema.optional(),
        contentId: objectIdSchema.optional(),
    })
    .refine(
        ({ expectedVersion: _expectedVersion, ...changes }) =>
            Object.keys(changes).length > 0,
        {
            message: "Provide at least one field to update",
        }
    );

// The expectedVersion field is used for optimistic concurrency control. It ensures that the reminder being updated has not been modified by another request since it was last read. If the expectedVersion does not match the current version of the reminder, the update will be rejected to prevent overwriting changes made by other requests.
// The reminderActionValidation schema is used to validate requests that perform actions on reminders, such as marking them as completed or cancelled. It requires the expectedVersion field to ensure that the action is performed on the correct version of the reminder.
export const reminderActionValidation = z.object({
    expectedVersion: expectedVersionSchema,
});
