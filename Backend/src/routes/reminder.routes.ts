import express from "express";

import reminderController from "../controllers/reminder.controller.js";

import {
    createRateLimiter,
} from "../middlewares/rateLimit.middleware.js";


const createReminderRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 10,
});

const getRemindersRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 60,
});

const updateReminderRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 20,
});

const router = express.Router();


// Create a reminder.
router.post(
    "/reminders",
    createReminderRateLimiter,
    reminderController.createReminder
);

// Load upcoming and overdue reminders.
router.get(
    "/reminders",
    getRemindersRateLimiter,
    reminderController.getReminders
);

// Edit a reminder.
router.patch(
    "/reminders/:id",
    updateReminderRateLimiter,
    reminderController.updateReminder
);

// Canonical endpoint: permanently remove an active reminder.
router.delete(
    "/reminders/:id",
    updateReminderRateLimiter,
    reminderController.deleteReminder
);


// Mark as done by permanently removing the reminder.
router.patch(
    "/reminders/:id/complete",
    updateReminderRateLimiter,
    reminderController.completeReminder
);

// Cancel by permanently removing the reminder.
router.patch(
    "/reminders/:id/cancel",
    updateReminderRateLimiter,
    reminderController.cancelReminder
);


export default router;