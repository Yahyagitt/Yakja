interface SendEmailInput {
    to: string;
    subject: string;
    text: string;
    html: string;
    idempotencyKey: string;
}

interface RelayResponse {
    ok?: boolean;
    duplicate?: boolean;
    error?: string;
}

const GOOGLE_RELAY_REQUEST_TIMEOUT_MS = 30_000;

export async function sendEmail({
    to,
    subject,
    text,
    html,
    idempotencyKey,
}: SendEmailInput): Promise<void> {
    const relayUrl =
        process.env.GOOGLE_APPS_SCRIPT_URL?.trim();

    const relaySecret =
        process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim();

    if (!relayUrl) {
        throw new Error(
            "GOOGLE_APPS_SCRIPT_URL is not configured",
        );
    }

    if (!relaySecret) {
        throw new Error(
            "GOOGLE_APPS_SCRIPT_SECRET is not configured",
        );
    }

    if (!idempotencyKey.trim()) {
        throw new Error(
            "An email idempotency key is required",
        );
    }

    let parsedUrl: URL;

    try {
        parsedUrl = new URL(relayUrl);
    } catch {
        throw new Error(
            "GOOGLE_APPS_SCRIPT_URL is not a valid URL",
        );
    }

    if (parsedUrl.protocol !== "https:") {
        throw new Error(
            "The Google Apps Script relay must use HTTPS",
        );
    }

    let response: Response;

    try {
        response = await fetch(relayUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify({
                secret: relaySecret,
                to,
                subject,
                text,
                html,
                idempotencyKey,
            }),
            signal: AbortSignal.timeout(
                GOOGLE_RELAY_REQUEST_TIMEOUT_MS,
            ),
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Unknown network error";

        console.error(
            "Google Apps Script relay request failed:",
            message,
        );

        throw new Error(
            "Unable to reach the Google Apps Script email relay",
        );
    }

    let relayResult: RelayResponse;

    try {
        relayResult =
            (await response.json()) as RelayResponse;
    } catch {
        console.error(
            "Google Apps Script relay returned an invalid response:",
            { httpStatus: response.status },
        );

        throw new Error(
            "Google Apps Script relay returned an invalid response",
        );
    }

    if (!response.ok || relayResult.ok !== true) {
        const relayError =
            typeof relayResult.error === "string"
                ? relayResult.error
                : "Unknown relay error";

        console.error(
            "Google Apps Script email delivery failed:",
            {
                httpStatus: response.status,
                error: relayError,
            },
        );

        throw new Error(
            `Google Apps Script email delivery failed: ${relayError}`,
        );
    }

    console.log(
        relayResult.duplicate
            ? "Email relay acknowledged a duplicate request."
            : "Email relay accepted the reminder email.",
    );
}