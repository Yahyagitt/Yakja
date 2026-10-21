
import nodemailer from "nodemailer";

interface SendEmailInput {
    to: string;
    subject: string;
    text: string;
    html: string;
    idempotencyKey: string;
}

export async function sendEmail({
    to,
    subject,
    text,
    html,
}: SendEmailInput): Promise<void> {
    const gmailUser = process.env.GMAIL_USER?.trim();
    const gmailAppPassword =
        process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");

    const fromName =
        process.env.GMAIL_FROM_NAME?.trim() || "Yakja Reminders";

    if (!gmailUser) {
        throw new Error("GMAIL_USER is not configured");
    }

    if (!gmailAppPassword) {
        throw new Error("GMAIL_APP_PASSWORD is not configured");
    }

    const transporter = nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,

        auth: {
            user: gmailUser,
            pass: gmailAppPassword,
        },

        // Prevent SMTP connections from waiting indefinitely.
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 15_000,
    });

    try {
        await transporter.sendMail({
            from: {
                name: fromName,
                address: gmailUser,
            },
            to,
            subject,
            text,
            html,
        });
    } catch (error: unknown) {
        const errorCode =
            typeof error === "object" &&
                error !== null &&
                "code" in error &&
                typeof error.code === "string"
                ? error.code
                : undefined;

        const responseCode =
            typeof error === "object" &&
                error !== null &&
                "responseCode" in error &&
                typeof error.responseCode === "number"
                ? error.responseCode
                : undefined;

        // Log diagnostic codes, never the SMTP password.
        console.error("Gmail SMTP delivery failed:", {
            code: errorCode,
            responseCode,
        });

        throw new Error(
            errorCode
                ? `Gmail SMTP delivery failed (${errorCode})`
                : "Gmail SMTP delivery failed",
        );
    } finally {
        transporter.close();
    }
}
