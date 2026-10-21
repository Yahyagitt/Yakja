//Protects and invokes the worker
import type { Request, Response } from "express";
import { timingSafeEqual } from "node:crypto";

import { processDueReminderEmails } from "../services/reminderEmail.service.js";

function hasValidCronSecret(req: Request): boolean {
    const configuredSecret = process.env.CRON_SECRET;

    if (!configuredSecret) {
        return false;
    }

    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
        return false;
    }

    const providedSecret = authorization.slice(
        "Bearer ".length,
    );

    const expected = Buffer.from(configuredSecret);
    const provided = Buffer.from(providedSecret);

    if (expected.length !== provided.length) {
        return false;
    }

    return timingSafeEqual(expected, provided);
}

async function dispatchReminderEmails(
    req: Request,
    res: Response,
) {
    if (!process.env.CRON_SECRET) {
        return res.status(503).json({
            message: "Scheduled email worker is not configured",
        });
    }

    if (!hasValidCronSecret(req)) {
        return res.status(401).json({
            message: "Unauthorized",
        });
    }

    try {
        const result = await processDueReminderEmails();

        return res.status(200).json({
            message: "Reminder email batch processed",
            ...result,
        });
    } catch (error: unknown) {
        console.error(
            "Reminder email worker failed:",
            error,
        );

        return res.status(500).json({
            message: "Failed to process reminder email batch",
        });
    }
}

export default {
    dispatchReminderEmails,
};