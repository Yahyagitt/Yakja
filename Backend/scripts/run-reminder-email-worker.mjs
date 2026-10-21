import "dotenv/config";

const REQUEST_TIMEOUT_MS = 12 * 60 * 1000;
const WORKER_PATH = "/internal/cron/reminders/email";

function getWorkerEndpoint(configuredBackendUrl) {
    let backendUrl;

    try {
        backendUrl = new URL(configuredBackendUrl);
    } catch {
        throw new Error(
            "REMINDER_WORKER_BACKEND_URL must be a valid backend origin URL.",
        );
    }

    const isLocalHttp =
        backendUrl.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]", "::1"].includes(
            backendUrl.hostname,
        );

    if (backendUrl.protocol !== "https:" && !isLocalHttp) {
        throw new Error(
            "Use an HTTPS URL for the deployed backend. HTTP is allowed only for localhost testing.",
        );
    }

    if (
        backendUrl.username ||
        backendUrl.password ||
        backendUrl.pathname !== "/" ||
        backendUrl.search ||
        backendUrl.hash
    ) {
        throw new Error(
            "REMINDER_WORKER_BACKEND_URL must contain only the backend origin, without credentials, a path, query, or fragment.",
        );
    }

    return new URL(WORKER_PATH, backendUrl);
}

function isRecord(value) {
    return typeof value === "object" && value !== null;
}

function isNonNegativeInteger(value) {
    return Number.isInteger(value) && value >= 0;
}

async function main() {
    const configuredBackendUrl =
        process.env.REMINDER_WORKER_BACKEND_URL?.trim();

    const cronSecret = process.env.CRON_SECRET?.trim();

    if (!configuredBackendUrl) {
        throw new Error(
            "REMINDER_WORKER_BACKEND_URL is not configured.",
        );
    }

    if (!cronSecret) {
        throw new Error("CRON_SECRET is not configured.");
    }

    const endpoint = getWorkerEndpoint(configuredBackendUrl);

    console.log("Starting Yakja reminder email worker invocation.");

    const response = await fetch(endpoint, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${cronSecret}`,
            Accept: "application/json",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
        // Never print the authorization header or secret values.
        throw new Error(
            `Backend reminder endpoint returned HTTP ${response.status}. Check the backend deployment, URL, and matching CRON_SECRET values.`,
        );
    }

    let payload;

    try {
        payload = await response.json();
    } catch {
        throw new Error(
            "Backend reminder endpoint returned a non-JSON response.",
        );
    }

    if (
        !isRecord(payload) ||
        !isNonNegativeInteger(payload.processed) ||
        !isNonNegativeInteger(payload.sent) ||
        !isNonNegativeInteger(payload.failed)
    ) {
        throw new Error(
            "Backend reminder endpoint returned an unexpected response shape.",
        );
    }

    console.log(JSON.stringify({
        event: "reminder_email_batch_completed",
        processed: payload.processed,
        sent: payload.sent,
        failed: payload.failed,
    }));

    if (payload.failed > 0) {
        // Failed reminders are recorded by the API and may be retried
        // by a later scheduled invocation.
        console.warn(
            `${payload.failed} reminder(s) reported a processing failure; inspect backend logs and reminder failureReason values.`,
        );
    }
}

main().catch((error) => {
    const message =
        error instanceof Error
            ? error.message
            : "Unknown worker invocation error";

    console.error(
        "Yakja reminder email worker invocation failed:",
        message,
    );

    process.exitCode = 1;
});