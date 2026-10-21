export type ReminderStatus =
    | "scheduled"
    | "due";

export type ReminderEmailStatus =
    | "pending"
    | "sending"
    | "sent"
    | "failed";

export interface Reminder {
    _id: string;
    userId: string;
    contentId?: string;

    title: string;
    note?: string;

    // JSON serializes MongoDB/JavaScript dates as strings.
    reminderAt: string;

    status: ReminderStatus;
    emailStatus: ReminderEmailStatus;

    emailAttempts: number;
    sentAt?: string;
    failureReason?: string;

    createdAt: string;
    updatedAt: string;

    // Mongoose's default document revision.
    // Optional only for compatibility with legacy documents.
    __v?: number;
}

export interface CreateReminderRequest {
    title: string;
    note?: string;
    reminderAt: string;
    contentId?: string;
}

export interface UpdateReminderRequest {
    // Revision loaded by the client when it began editing.
    expectedVersion: number;

    title?: string;
    note?: string;
    reminderAt?: string;
    contentId?: string;
}

export interface ReminderResponse {
    message: string;
    reminder: Reminder;
}

export interface ReminderActionResponse {
    message: string;
}

export interface ReminderListResponse {
    message: string;
    reminders: Reminder[];
}

export class ReminderApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = "ReminderApiError";
        this.status = status;
    }
}

// Published by any UI surface that successfully creates or mutates a reminder.
// The mounted Reminders page listens for this event, even while it is hidden.
export const REMINDERS_CHANGED_EVENT = "yakja:reminders-changed";

const API_URL: string | undefined = import.meta.env.VITE_API_URL;

type RequestOptions = {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
};

async function reminderRequest<T>(
    path: string,
    token: string,
    options: RequestOptions = {}
): Promise<T> {
    if (!API_URL) {
        throw new Error("VITE_API_URL is not configured");
    }

    if (!token) {
        throw new Error(
            "Authentication token is missing. Please sign in again."
        );
    }

    const method = options.method ?? "GET";

    const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
    };

    let body: string | undefined;

    if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(options.body);
    }

    let response: Response;

    try {
        response = await fetch(
            `${API_URL}/api/v1/reminders${path}`,
            {
                method,
                headers,
                ...(body !== undefined ? { body } : {}),
            }
        );
    } catch {
        throw new Error(
            "Could not reach the server. Check your connection and retry."
        );
    }

    let data: unknown;

    try {
        data = await response.json();
    } catch {
        throw new ReminderApiError(
            "The server returned an invalid response",
            response.status
        );
    }

    const responseData =
        typeof data === "object" && data !== null
            ? (data as { message?: unknown })
            : {};

    if (!response.ok) {
        const message =
            typeof responseData.message === "string"
                ? responseData.message
                : "Reminder request failed";

        throw new ReminderApiError(message, response.status);
    }

    return data as T;
}

export function getReminders(
    token: string
): Promise<ReminderListResponse> {
    return reminderRequest<ReminderListResponse>("", token);
}

export function createReminder(
    payload: CreateReminderRequest,
    token: string,
    idempotencyKey: string
): Promise<ReminderResponse> {
    if (!idempotencyKey || idempotencyKey.length < 16) {
        throw new Error("A valid idempotency key is required");
    }

    return reminderRequest<ReminderResponse>(
        "",
        token,
        {
            method: "POST",
            body: {
                ...payload,
                idempotencyKey,
            },
        }
    );
}

export function updateReminder(
    id: string,
    payload: UpdateReminderRequest,
    token: string
): Promise<ReminderResponse> {
    if (!Number.isInteger(payload.expectedVersion) ||
        payload.expectedVersion < 0) {
        throw new Error("A valid expected reminder revision is required");
    }

    return reminderRequest<ReminderResponse>(
        `/${encodeURIComponent(id)}`,
        token,
        {
            method: "PATCH",
            body: payload,
        }
    );
}

export function deleteReminder(
    id: string,
    token: string,
    expectedVersion: number
): Promise<ReminderActionResponse> {
    if (
        !Number.isInteger(expectedVersion) ||
        expectedVersion < 0
    ) {
        throw new Error(
            "A valid expected reminder revision is required"
        );
    }

    return reminderRequest<ReminderActionResponse>(
        `/${encodeURIComponent(id)}`,
        token,
        {
            method: "DELETE",
            body: { expectedVersion },
        }
    );
}


export function completeReminder(
    id: string,
    token: string,
    expectedVersion: number
): Promise<ReminderActionResponse> {
    if (
        !Number.isInteger(expectedVersion) ||
        expectedVersion < 0
    ) {
        throw new Error(
            "A valid expected reminder revision is required"
        );
    }

    return reminderRequest<ReminderActionResponse>(
        `/${encodeURIComponent(id)}/complete`,
        token,
        {
            method: "PATCH",
            body: { expectedVersion },
        }
    );
}

export function cancelReminder(
    id: string,
    token: string,
    expectedVersion: number
): Promise<ReminderActionResponse> {
    if (
        !Number.isInteger(expectedVersion) ||
        expectedVersion < 0
    ) {
        throw new Error(
            "A valid expected reminder revision is required"
        );
    }

    return reminderRequest<ReminderActionResponse>(
        `/${encodeURIComponent(id)}/cancel`,
        token,
        {
            method: "PATCH",
            body: { expectedVersion },
        }
    );
}