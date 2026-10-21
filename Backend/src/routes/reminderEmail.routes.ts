import express from "express";

import reminderEmailController from
    "../controllers/reminderEmail.controller.js";

const router = express.Router();

router.get(
    "/internal/cron/reminders/email",
    reminderEmailController.dispatchReminderEmails,
);

export default router;