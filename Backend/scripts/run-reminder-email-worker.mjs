
import "dotenv/config";

const REQUEST_TIMEOUT_MS = 12 * 60 * 1000;
const WORKER_PATH = "/internal/cron/reminders/email";
const WATCH_INTERVAL_MS = 5 * 60 * 1000;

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
        ["localhost", "127.0.0.1", "[::1]"].includes(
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

    console.log(
        JSON.stringify({
            event: "reminder_email_batch_completed",
            processed: payload.processed,
            sent: payload.sent,
            failed: payload.failed,
        }),
    );

    if (payload.failed > 0) {
        console.warn(
            `${payload.failed} reminder(s) reported a processing failure; inspect backend logs and reminder failureReason values.`,
        );
    }
}

function logInvocationError(error) {
    const message =
        error instanceof Error
            ? error.message
            : "Unknown worker invocation error";

    console.error(
        "Yakja reminder email worker invocation failed:",
        message,
    );
}

async function sleep(milliseconds) {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function runWatchMode() {
    const configuredBackendUrl =
        process.env.REMINDER_WORKER_BACKEND_URL?.trim();

    if (!configuredBackendUrl) {
        throw new Error(
            "REMINDER_WORKER_BACKEND_URL is not configured.",
        );
    }

    // Watch mode is intended exclusively for local development.
    // It must never repeatedly invoke a deployed production backend.
    const backendUrl = new URL(configuredBackendUrl);

    const isLocalHttp =
        backendUrl.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(
            backendUrl.hostname,
        );

    if (!isLocalHttp) {
        throw new Error(
            "Local watch mode only supports localhost. Set REMINDER_WORKER_BACKEND_URL to http://localhost:3000.",
        );
    }

    // Also validate that the configured value contains only an origin.
    getWorkerEndpoint(configuredBackendUrl);

    console.log(
        "Yakja local reminder worker started. " +
        "It will run immediately, then wait five minutes after each invocation. " +
        "Press Ctrl+C to stop.",
    );

    while (true) {
        try {
            await main();
        } catch (error) {
            // Keep local development running if one invocation fails.
            logInvocationError(error);
        }

        // Wait after completion, so invocations never overlap.
        await sleep(WATCH_INTERVAL_MS);
    }
}

if (process.argv.includes("--watch")) {
    runWatchMode().catch((error) => {
        logInvocationError(error);
        process.exitCode = 1;
    });
} else {
    // Production scheduled jobs retain one-shot behavior.
    main().catch((error) => {
        logInvocationError(error);
        process.exitCode = 1;
    });
}
