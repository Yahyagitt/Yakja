const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;
const YEAR_MS = 365 * DAY_MS;

type RelativeTimeUnit = "year" | "month" | "week" | "day" | "hour" | "minute";

const RELATIVE_TIME_UNITS: ReadonlyArray<{
    durationMs: number;
    unit: RelativeTimeUnit;
}> = [
    { durationMs: YEAR_MS, unit: "year" },
    { durationMs: MONTH_MS, unit: "month" },
    { durationMs: WEEK_MS, unit: "week" },
    { durationMs: DAY_MS, unit: "day" },
    { durationMs: HOUR_MS, unit: "hour" },
    { durationMs: MINUTE_MS, unit: "minute" },
];

const relativeTimeFormatter = new Intl.RelativeTimeFormat("en", {
    numeric: "always",
});

/**
 * Formats a server-provided ISO date as a stable, human-readable relative age.
 * Invalid or unexpectedly future dates are reported instead of being invented.
 * Pass `now` explicitly in tests to keep the output deterministic.
 */
export function formatRelativeDate(
    value: string | null | undefined,
    now: Date = new Date(),
): string {
    if (!value) {
        return "date unavailable";
    }

    const timestamp = Date.parse(value);
    const nowTimestamp = now.getTime();

    if (!Number.isFinite(timestamp) || !Number.isFinite(nowTimestamp)) {
        return "date unavailable";
    }

    const elapsedMs = nowTimestamp - timestamp;

    // Allow tiny clock differences, but do not describe a future save as past.
    if (elapsedMs < -MINUTE_MS) {
        return "date unavailable";
    }

    if (elapsedMs < MINUTE_MS) {
        return "just now";
    }

    for (const { durationMs, unit } of RELATIVE_TIME_UNITS) {
        if (elapsedMs >= durationMs) {
            const amount = Math.floor(elapsedMs / durationMs);
            return relativeTimeFormatter.format(-amount, unit);
        }
    }

    return "just now";
}
