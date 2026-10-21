import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type SubmitEvent,
} from "react";

import { useAuth, useUser } from "@clerk/react";

import {
    cancelReminder,
    completeReminder,
    createReminder,
    getReminders,
    ReminderApiError,
    updateReminder,
    REMINDERS_CHANGED_EVENT,
} from "../api/reminder.api";

import type {
    Reminder,
    CreateReminderRequest,
    UpdateReminderRequest,
} from "../api/reminder.api";

import type { BrainZenContentItem } from "./brainzen/brainzenContentUtils";

import "../css/RemindersPage.css";


type ReminderCenterProps = {
    allContent?: ReadonlyArray<BrainZenContentItem>;
    onMissedCountChange?: (count: number) => void;
    onViewContent: (contentId: string) => void;
};

type ReminderAction = "complete" | "cancel";

type PendingReminderAction = {
    reminder: Reminder;
    action: ReminderAction;
};

type ReminderIconName =
    | "bell"
    | "calendar"
    | "check"
    | "close"
    | "edit"
    | "link"
    | "refresh"
    | "clock";


function ReminderIcon({
    name,
    size = 18,
}: {
    name: ReminderIconName;
    size?: number;
}) {
    return (
        <svg
            aria-hidden="true"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {name === "bell" && (
                <>
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                    <path d="M10 21h4" />
                </>
            )}
            {name === "calendar" && (
                <>
                    <rect x="3" y="5" width="18" height="16" rx="2" />
                    <path d="M16 3v4M8 3v4M3 10h18" />
                </>
            )}
            {name === "check" && <path d="m5 12 4 4L19 6" />}
            {name === "close" && <path d="m6 6 12 12M18 6 6 18" />}
            {name === "edit" && (
                <>
                    <path d="m14 5 5 5" />
                    <path d="M4 20h4l11-11a2.1 2.1 0 0 0-4-4L4 16v4Z" />
                </>
            )}
            {name === "link" && (
                <>
                    <path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0" />
                    <path d="m14 10.5 1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0" />
                    <path d="m8.5 15 7-7" />
                </>
            )}
            {name === "refresh" && (
                <>
                    <path d="M20 7v5h-5" />
                    <path d="M4 17v-5h5" />
                    <path d="M5.8 9A7 7 0 0 1 18.3 7L20 12M4 12l1.7 5A7 7 0 0 0 18.2 15" />
                </>
            )}
            {name === "clock" && (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3.5 2" />
                </>
            )}
        </svg>
    );
}


// Convert an instant to the local values used by <input type="date"> and <input type="time">.
function toLocalDateTimeValue(date: Date): string {
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60_000)
        .toISOString()
        .slice(0, 16);
}

function getErrorMessage(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
}

function createIdempotencyKey(): string {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
        return crypto.randomUUID();
    }

    return `yakja-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function formatReminderDate(dateValue: string): string {
    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Invalid date";
    }

    const now = new Date();
    const dateAtMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const todayAtMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayDifference = Math.round(
        (dateAtMidnight.getTime() - todayAtMidnight.getTime()) / 86_400_000,
    );

    const time = date.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
    });

    if (dayDifference === 0) return `Today · ${time}`;
    if (dayDifference === 1) return `Tomorrow · ${time}`;
    if (dayDifference === -1) return `Yesterday · ${time}`;

    const day = date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
    });

    return `${day} · ${time}`;
}


export default function ReminderCenter({
    allContent = [],
    onMissedCountChange,
    onViewContent,
}: ReminderCenterProps) {
    const { getToken } = useAuth();
    const { user } = useUser();

    const [reminders, setReminders] = useState<Reminder[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [activeActionId, setActiveActionId] = useState<string | null>(null);

    const [listError, setListError] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [pendingAction, setPendingAction] = useState<PendingReminderAction | null>(null);

    const [title, setTitle] = useState("");
    const [note, setNote] = useState("");
    const [reminderDate, setReminderDate] = useState("");
    const [reminderTime, setReminderTime] = useState("");
    const [minDate, setMinDate] = useState("");
    const [minTime, setMinTime] = useState("");
    const [reminderContentId, setReminderContentId] = useState("");

    const [browserPermission, setBrowserPermission] = useState<
        NotificationPermission | "unsupported"
    >(() => {
        if (typeof window !== "undefined" && "Notification" in window) {
            return Notification.permission;
        }
        return "unsupported";
    });

    // Preserve the existing per-user notification dedupe behavior.
    const notifiedReminderKeys = useRef(new Set<string>());

    // A retry with the same payload reuses the same key if the prior response was lost.
    const createRequestRef = useRef<{
        fingerprint: string;
        key: string;
    } | null>(null);

    // Refs close the short gap before React rerenders after a rapid second click.
    const submitInProgressRef = useRef(false);
    const actionInProgressRef = useRef(false);

    // A slower, older list request must never overwrite a newer list.
    const loadRequestSequenceRef = useRef(0);
    const hasCompletedInitialLoadRef = useRef(false);
    const observedUserIdRef = useRef<string | undefined>(user?.id);

    const sortedContent = useMemo(() => {
        return [...allContent].sort((left, right) => {
            const leftTitle = left.title.trim() || "Untitled resource";
            const rightTitle = right.title.trim() || "Untitled resource";
            return leftTitle.localeCompare(rightTitle, undefined, {
                sensitivity: "base",
            });
        });
    }, [allContent]);

    const contentTitleById = useMemo(
        () => new Map<string, string>(
            allContent.map((item) => [item._id, item.title.trim() || "Untitled resource"] as const),
        ),
        [allContent],
    );

    const missedReminders = useMemo(
        () => reminders
            .filter((reminder) => reminder.status === "due")
            .sort((left, right) => new Date(left.reminderAt).getTime() - new Date(right.reminderAt).getTime()),
        [reminders],
    );

    const upcomingReminders = useMemo(
        () => reminders
            .filter((reminder) => reminder.status === "scheduled")
            .sort((left, right) => new Date(left.reminderAt).getTime() - new Date(right.reminderAt).getTime()),
        [reminders],
    );

    const missedReminderTotal = missedReminders.length;

    useEffect(() => {
        onMissedCountChange?.(missedReminderTotal);
    }, [missedReminderTotal, onMissedCountChange]);

    const isFormOpen = isCreateOpen || editingReminder !== null;


    // ------------------------------------------------------
    // LOAD + SYNCHRONIZE ACTIVE REMINDERS
    // ------------------------------------------------------

    const loadReminders = useCallback(
        async (providedToken?: string) => {
            const requestSequence = ++loadRequestSequenceRef.current;

            try {
                const token = await (
                    providedToken
                        ? Promise.resolve(providedToken)
                        : getToken()
                );

                if (!token) {
                    throw new Error(
                        "Your session could not be verified. Please sign in again.",
                    );
                }

                if (requestSequence === loadRequestSequenceRef.current) {
                    if (!hasCompletedInitialLoadRef.current) {
                        setIsLoading(true);
                    }
                    setListError(null);
                }

                const data = await getReminders(token);

                if (requestSequence === loadRequestSequenceRef.current) {
                    setReminders(data.reminders);
                }
            } catch (error: unknown) {
                if (requestSequence === loadRequestSequenceRef.current) {
                    setListError(getErrorMessage(error, "Failed to load reminders"));
                }
            } finally {
                if (requestSequence === loadRequestSequenceRef.current) {
                    setIsLoading(false);
                    hasCompletedInitialLoadRef.current = true;
                }
            }
        },
        [getToken],
    );

    useEffect(() => {
        const userChanged = observedUserIdRef.current !== user?.id;
        observedUserIdRef.current = user?.id;

        if (userChanged) {
            // Invalidate any request started under the previous account immediately.
            loadRequestSequenceRef.current += 1;
            hasCompletedInitialLoadRef.current = false;
        }

        // Defer account-change state updates to avoid a synchronous state update in the effect.
        const initialLoadTimeout = window.setTimeout(() => {
            if (userChanged) {
                setReminders([]);
                setListError(null);
                setIsLoading(true);
            }
            void loadReminders();
        }, 0);

        // Reminders stay mounted while hidden so this refresh also keeps due reminders current.
        const intervalId = window.setInterval(() => {
            if (document.visibilityState === "visible") {
                void loadReminders();
            }
        }, 60_000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                void loadReminders();
            }
        };

        const handleExternalReminderChange = () => {
            void loadReminders();
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener(REMINDERS_CHANGED_EVENT, handleExternalReminderChange);

        return () => {
            window.clearTimeout(initialLoadTimeout);
            window.clearInterval(intervalId);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener(REMINDERS_CHANGED_EVENT, handleExternalReminderChange);
        };
    }, [loadReminders, user?.id]);


    // ------------------------------------------------------
    // OPTIONAL BROWSER NOTIFICATIONS
    // ------------------------------------------------------

    useEffect(() => {
        if (
            browserPermission !== "granted" ||
            !user?.id ||
            typeof window === "undefined" ||
            !("Notification" in window)
        ) {
            return;
        }

        const dueReminders = reminders.filter((reminder) => reminder.status === "due");
        const storageKey = `yakja:reminder-notifications:${user.id}`;
        let previouslyNotified: string[] = [];

        try {
            const storedValue = localStorage.getItem(storageKey);
            if (storedValue) {
                const parsed: unknown = JSON.parse(storedValue);
                if (Array.isArray(parsed)) {
                    previouslyNotified = parsed.filter(
                        (value): value is string => typeof value === "string",
                    );
                }
            }
        } catch {
            // In-app reminders still work if local storage is unavailable.
        }

        const notifiedKeys = new Set([
            ...previouslyNotified,
            ...notifiedReminderKeys.current,
        ]);

        for (const reminder of dueReminders) {
            const notificationKey =
                `${reminder._id}:${new Date(reminder.reminderAt).getTime()}`;

            if (notifiedKeys.has(notificationKey)) continue;

            try {
                const notification = new Notification(
                    `Missed reminder: ${reminder.title}`,
                    {
                        body: reminder.note || `Scheduled for ${formatReminderDate(reminder.reminderAt)}`,
                        tag: notificationKey,
                    },
                );

                notification.onclick = () => {
                    window.focus();
                    notification.close();
                };

                notifiedKeys.add(notificationKey);
                notifiedReminderKeys.current.add(notificationKey);
            } catch (error) {
                console.error("Unable to display browser notification:", error);
            }
        }

        try {
            localStorage.setItem(storageKey, JSON.stringify([...notifiedKeys].slice(-500)));
        } catch {
            // Notification display does not depend on local storage.
        }
    }, [browserPermission, reminders, user?.id]);


    // Escape closes a dialog only when no mutation is in progress.
    useEffect(() => {
        if (!isFormOpen && !pendingAction) return;

        function handleDialogKeyDown(event: KeyboardEvent) {
            if (event.key !== "Escape" || isSaving || activeActionId !== null) return;
            setIsCreateOpen(false);
            setEditingReminder(null);
            setPendingAction(null);
            setFormError(null);
        }

        document.addEventListener("keydown", handleDialogKeyDown);
        return () => document.removeEventListener("keydown", handleDialogKeyDown);
    }, [isFormOpen, pendingAction, isSaving, activeActionId]);


    async function handleEnableBrowserNotifications() {
        if (typeof window === "undefined" || !("Notification" in window)) {
            setMessage("Browser notifications are not supported here.");
            setBrowserPermission("unsupported");
            return;
        }

        try {
            const permission = await Notification.requestPermission();
            setBrowserPermission(permission);

            if (permission === "granted") {
                setMessage("Browser notifications are enabled.");
            } else if (permission === "denied") {
                setMessage(
                    "Browser notifications are blocked by your browser. You can still review reminders inside Yakja.",
                );
            } else {
                setMessage("Browser notification permission has not been granted.");
            }
        } catch {
            setMessage("Unable to request browser notification permission.");
        }
    }


    // ------------------------------------------------------
    // CREATE / EDIT FORM
    // ------------------------------------------------------

    function resetForm() {
        // Closing a form ends that create intent; only an in-place retry reuses its key.
        createRequestRef.current = null;
        setIsCreateOpen(false);
        setEditingReminder(null);
        setTitle("");
        setNote("");
        setReminderDate("");
        setReminderTime("");
        setReminderContentId("");
        setFormError(null);
    }

    function openCreateForm() {
        createRequestRef.current = null;
        const now = new Date();
        const localNow = toLocalDateTimeValue(now);
        const minimum = localNow.slice(0, 16);

        const defaultReminderDate = new Date(now.getTime() + 2 * 60 * 60 * 1000);
        defaultReminderDate.setMinutes(0, 0, 0);
        const defaultLocal = toLocalDateTimeValue(defaultReminderDate);

        setEditingReminder(null);
        setIsCreateOpen(true);
        setTitle("");
        setNote("");
        setReminderContentId("");
        setMinDate(minimum.slice(0, 10));
        setMinTime(minimum.slice(11, 16));
        setReminderDate(defaultLocal.slice(0, 10));
        setReminderTime(defaultLocal.slice(11, 16));
        setFormError(null);
        setMessage(null);
    }

    function openEditForm(reminder: Reminder) {
        const localDateTime = toLocalDateTimeValue(new Date(reminder.reminderAt));
        const currentMinimum = toLocalDateTimeValue(new Date());

        setIsCreateOpen(false);
        setEditingReminder(reminder);
        setTitle(reminder.title);
        setNote(reminder.note ?? "");
        setReminderDate(localDateTime.slice(0, 10));
        setReminderTime(localDateTime.slice(11, 16));
        setReminderContentId(reminder.contentId ?? "");
        setMinDate(currentMinimum.slice(0, 10));
        setMinTime(currentMinimum.slice(11, 16));
        setFormError(null);
        setMessage(null);
    }

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitInProgressRef.current) return;

        submitInProgressRef.current = true;
        setIsSaving(true);
        setFormError(null);
        setMessage(null);

        let requestToken: string | undefined;

        try {
            const token = await getToken();
            requestToken = token ?? undefined;

            if (!token) {
                throw new Error("Your session could not be verified. Please sign in again.");
            }

            const trimmedTitle = title.trim();
            if (!trimmedTitle) {
                throw new Error("Give this reminder a title.");
            }

            const parsedDate = new Date(`${reminderDate}T${reminderTime}`);
            if (Number.isNaN(parsedDate.getTime())) {
                throw new Error("Enter a valid reminder date and time.");
            }

            if (editingReminder) {
                const originalTime = new Date(editingReminder.reminderAt).getTime();
                const timeChanged = parsedDate.getTime() !== originalTime;

                if (timeChanged && parsedDate.getTime() <= Date.now()) {
                    throw new Error("A rescheduled reminder must be in the future.");
                }

                const payload: UpdateReminderRequest = {
                    expectedVersion: editingReminder.__v ?? 0,
                };

                let hasChanges = false;

                if (trimmedTitle !== editingReminder.title) {
                    payload.title = trimmedTitle;
                    hasChanges = true;
                }

                const trimmedNote = note.trim();
                if (trimmedNote !== (editingReminder.note ?? "")) {
                    payload.note = trimmedNote;
                    hasChanges = true;
                }

                if (timeChanged) {
                    payload.reminderAt = parsedDate.toISOString();
                    hasChanges = true;
                }

                const originalContentId = editingReminder.contentId ?? "";
                if (reminderContentId !== originalContentId) {
                    // The current backend contract accepts a contentId when adding/changing a link,
                    // but does not accept null to remove an existing link.
                    if (!reminderContentId && originalContentId) {
                        throw new Error(
                            "This reminder's existing content link cannot be removed by the current API. Choose another resource or keep the existing link.",
                        );
                    }

                    if (reminderContentId) {
                        payload.contentId = reminderContentId;
                        hasChanges = true;
                    }
                }

                if (!hasChanges) {
                    resetForm();
                    setMessage("No changes to save.");
                    return;
                }

                const data = await updateReminder(editingReminder._id, payload, token);
                setReminders((current) => current.map((reminder) =>
                    reminder._id === data.reminder._id ? data.reminder : reminder,
                ));
                setMessage(data.message);
                resetForm();
                await loadReminders(token);
                return;
            }

            if (parsedDate.getTime() <= Date.now()) {
                throw new Error("Choose a date and time in the future.");
            }

            const payload: CreateReminderRequest = {
                title: trimmedTitle,
                ...(note.trim() ? { note: note.trim() } : {}),
                reminderAt: parsedDate.toISOString(),
                ...(reminderContentId ? { contentId: reminderContentId } : {}),
            };

            const fingerprint = JSON.stringify(payload);
            if (
                !createRequestRef.current ||
                createRequestRef.current.fingerprint !== fingerprint
            ) {
                createRequestRef.current = {
                    fingerprint,
                    key: createIdempotencyKey(),
                };
            }

            const data = await createReminder(
                payload,
                token,
                createRequestRef.current.key,
            );

            createRequestRef.current = null;
            setReminders((current) => {
                const existingIndex = current.findIndex((reminder) => reminder._id === data.reminder._id);
                if (existingIndex === -1) return [...current, data.reminder];
                return current.map((reminder) => reminder._id === data.reminder._id ? data.reminder : reminder);
            });
            setMessage(data.message);
            resetForm();
            await loadReminders(token);
        } catch (error: unknown) {
            const errorMessage = getErrorMessage(error, "Failed to save reminder");

            if (error instanceof ReminderApiError && error.status === 409 && requestToken) {
                await loadReminders(requestToken);
                setFormError(
                    "This reminder changed or was acted on elsewhere. The list has been refreshed; review the latest reminder and try again.",
                );
            } else {
                setFormError(errorMessage);
            }
        } finally {
            setIsSaving(false);
            submitInProgressRef.current = false;
        }
    }


    // ------------------------------------------------------
    // CONFIRMED DONE / CANCEL ACTIONS
    // ------------------------------------------------------

    async function handleReminderAction(
        reminder: Reminder,
        action: ReminderAction,
    ) {
        if (actionInProgressRef.current) return;

        actionInProgressRef.current = true;
        setActiveActionId(reminder._id);
        setListError(null);
        setMessage(null);

        let requestToken: string | undefined;

        try {
            const token = await getToken();
            requestToken = token ?? undefined;
            if (!token) {
                throw new Error("Your session could not be verified. Please sign in again.");
            }

            // Send the exact server revision the user saw when opening confirmation.
            const expectedVersion = reminder.__v ?? 0;
            const data = action === "complete"
                ? await completeReminder(reminder._id, token, expectedVersion)
                : await cancelReminder(reminder._id, token, expectedVersion);

            setPendingAction(null);
            setReminders((current) => current.filter((item) => item._id !== reminder._id));
            setMessage(data.message);
            if (editingReminder?._id === reminder._id) resetForm();
            await loadReminders(token);
        } catch (error: unknown) {
            if (error instanceof ReminderApiError && error.status === 409 && requestToken) {
                await loadReminders(requestToken);
                setListError(
                    "This reminder changed or was acted on elsewhere. The list has been refreshed.",
                );
            } else {
                setListError(getErrorMessage(error, "Failed to update reminder"));
            }
            setPendingAction(null);
        } finally {
            setActiveActionId(null);
            actionInProgressRef.current = false;
        }
    }

    function requestReminderAction(reminder: Reminder, action: ReminderAction) {
        setListError(null);
        setMessage(null);
        setPendingAction({ reminder, action });
    }


    const isNotificationButtonDisabled =
        browserPermission === "granted" || browserPermission === "unsupported";

    const noActiveReminders = !isLoading && !listError && reminders.length === 0;


    return (
        <section className="yk-reminders-page" aria-labelledby="yk-reminders-page-title">
            <header className="yk-reminders-hero">
                <div className="yk-reminders-hero-copy">
                    <p className="yk-reminders-kicker"><span aria-hidden="true" /> REMINDERS</p>
                    <h1 id="yk-reminders-page-title">Your Reminders</h1>
                    <p>A quiet place for the things you want to return to.</p>
                </div>

                <button
                    type="button"
                    className="yk-reminders-new-button"
                    onClick={openCreateForm}
                >
                    <span aria-hidden="true">+</span>
                    New Reminder
                </button>
            </header>

            <div className="yk-reminders-body">
                <aside className="yk-reminders-notification-banner" aria-label="Browser notification settings">
                    <div className="yk-reminders-notification-icon"><ReminderIcon name="bell" size={21} /></div>
                    <div className="yk-reminders-notification-copy">
                        <strong>Browser notifications are optional</strong>
                        <p>Missed reminders remain visible here when you reopen Yakja.</p>
                    </div>
                    <button
                        type="button"
                        className="yk-reminders-notification-button"
                        disabled={isNotificationButtonDisabled}
                        onClick={() => void handleEnableBrowserNotifications()}
                    >
                        <ReminderIcon name="bell" size={16} />
                        {browserPermission === "granted"
                            ? "Notifications enabled"
                            : browserPermission === "denied"
                                ? "Notifications blocked"
                                : browserPermission === "unsupported"
                                    ? "Not supported"
                                    : "Enable notifications"}
                    </button>
                </aside>

                {message && (
                    <p className="yk-reminders-feedback yk-reminders-feedback-success" role="status">
                        {message}
                    </p>
                )}

                {listError && (
                    <div className="yk-reminders-load-error" role="alert">
                        <span>{listError}</span>
                        <button type="button" onClick={() => void loadReminders()}>
                            Retry
                        </button>
                    </div>
                )}

                {isLoading && reminders.length === 0 ? (
                    <div className="yk-reminders-loading" role="status" aria-live="polite">
                        <span className="yk-reminders-spinner" aria-hidden="true" />
                        <p>Gathering your reminders…</p>
                    </div>
                ) : noActiveReminders ? (
                    <div className="yk-reminders-empty-state">
                        <div className="yk-reminders-orbit" aria-hidden="true">
                            <svg viewBox="0 0 220 220" fill="none">
                                <circle cx="110" cy="110" r="68" />
                                <circle cx="110" cy="110" r="82" />
                                <path d="M17 91A96 96 0 0 1 203 91" className="yk-reminders-orbit-red" />
                                <path d="M28 143A96 96 0 0 0 203 127" />
                                <circle cx="185" cy="54" r="5" className="yk-reminders-orbit-dot-light" />
                                <circle cx="18" cy="134" r="4.5" className="yk-reminders-orbit-dot-red" />
                            </svg>
                            <div className="yk-reminders-orbit-core"><ReminderIcon name="bell" size={36} /></div>
                        </div>
                        <h2>Nothing waiting for you — yet.</h2>
                        <p>Set a reminder for something you want to revisit.</p>
                        <p>It can be linked to BrainZen or kept on its own.</p>
                        <button type="button" className="yk-reminders-empty-button" onClick={openCreateForm}>
                            <span aria-hidden="true">+</span>
                            Create your first reminder
                        </button>
                    </div>
                ) : (
                    <div className="yk-reminders-groups">
                        {missedReminders.length > 0 && (
                            <section className="yk-reminders-group is-missed-group" aria-labelledby="yk-reminders-missed-heading">
                                <header className="yk-reminders-group-heading">
                                    <h2 id="yk-reminders-missed-heading">MISSED</h2>
                                    <p>{missedReminderTotal} {missedReminderTotal === 1 ? "reminder needs" : "reminders need"} your attention</p>
                                </header>

                                <div className="yk-reminders-list">
                                    {missedReminders.map((reminder) => (
                                        <ReminderCard
                                            key={reminder._id}
                                            reminder={reminder}
                                            contentTitle={reminder.contentId ? contentTitleById.get(reminder.contentId) : undefined}
                                            isBusy={isSaving || activeActionId !== null}
                                            activeActionId={activeActionId}
                                            onEdit={openEditForm}
                                            onAction={requestReminderAction}
                                            onViewContent={onViewContent}
                                        />
                                    ))}
                                </div>
                            </section>
                        )}

                        {upcomingReminders.length > 0 && (
                            <section className="yk-reminders-group is-upcoming-group" aria-labelledby="yk-reminders-upcoming-heading">
                                <header className="yk-reminders-group-heading">
                                    <h2 id="yk-reminders-upcoming-heading">UPCOMING</h2>
                                    <p>Your next reminders</p>
                                </header>

                                <div className="yk-reminders-list">
                                    {upcomingReminders.map((reminder) => (
                                        <ReminderCard
                                            key={reminder._id}
                                            reminder={reminder}
                                            contentTitle={reminder.contentId ? contentTitleById.get(reminder.contentId) : undefined}
                                            isBusy={isSaving || activeActionId !== null}
                                            activeActionId={activeActionId}
                                            onEdit={openEditForm}
                                            onAction={requestReminderAction}
                                            onViewContent={onViewContent}
                                        />
                                    ))}
                                </div>
                            </section>
                        )}

                        <footer className="yk-reminders-footnote">
                            <ReminderIcon name="clock" size={20} />
                            <p>Reminders are ordered by scheduled time. Reschedule missed reminders or mark them done when finished.</p>
                        </footer>
                    </div>
                )}
            </div>

            {isFormOpen && (
                <div
                    className="yk-modal-backdrop yk-reminder-dialog-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !isSaving) resetForm();
                    }}
                >
                    <section
                        className="yk-reminder-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="yk-reminders-form-title"
                    >
                        <header className="yk-reminder-heading">
                            <div>
                                <p className="yk-modal-kicker yk-reminder-kicker">REMINDERS <span>·</span> {editingReminder ? "EDIT" : "NEW"}</p>
                                <h2 id="yk-reminders-form-title">{editingReminder ? "Edit reminder" : "Set a reminder"}</h2>
                                <p>{editingReminder ? "Adjust the details or choose a new time." : "Choose when you want Yakja to bring this back to you."}</p>
                            </div>
                            <button
                                type="button"
                                className="yk-modal-close"
                                aria-label="Close reminder form"
                                disabled={isSaving}
                                onClick={resetForm}
                            >
                                ×
                            </button>
                        </header>

                        <form className="yk-reminder-form" onSubmit={(event) => void handleSubmit(event)}>
                            <div className="yk-reminder-field">
                                <label htmlFor="yk-reminders-form-title-input">Reminder title <span>*</span></label>
                                <p>What should you return to?</p>
                                <div className="yk-reminder-title-input-wrap">
                                    <input
                                        id="yk-reminders-form-title-input"
                                        type="text"
                                        value={title}
                                        maxLength={120}
                                        autoFocus
                                        required
                                        placeholder="e.g. Finish the React tutorial"
                                        onChange={(event) => setTitle(event.target.value)}
                                    />
                                    <span>{title.length}/120</span>
                                </div>
                            </div>

                            <div className="yk-reminder-field">
                                <label htmlFor="yk-reminders-form-note">Note <span className="yk-optional">· Optional</span></label>
                                <p>Add context for your future self.</p>
                                <textarea
                                    id="yk-reminders-form-note"
                                    rows={3}
                                    value={note}
                                    maxLength={1000}
                                    placeholder="Continue from the section about useEffect…"
                                    onChange={(event) => setNote(event.target.value)}
                                />
                            </div>

                            <div className="yk-reminder-field">
                                <label>Date &amp; time <span>*</span></label>
                                <p>Choose a future date and time.</p>
                                <div className="yk-reminder-date-time">
                                    <label className="yk-reminder-date-input" htmlFor="yk-reminders-form-date">
                                        <ReminderIcon name="calendar" size={18} />
                                        <input
                                            id="yk-reminders-form-date"
                                            type="date"
                                            aria-label="Reminder date"
                                            value={reminderDate}
                                            min={editingReminder ? undefined : minDate}
                                            required
                                            onChange={(event) => setReminderDate(event.target.value)}
                                        />
                                    </label>
                                    <label className="yk-reminder-time-input" htmlFor="yk-reminders-form-time">
                                        <span aria-hidden="true">◷</span>
                                        <input
                                            id="yk-reminders-form-time"
                                            type="time"
                                            aria-label="Reminder time"
                                            value={reminderTime}
                                            min={!editingReminder && reminderDate === minDate ? minTime : undefined}
                                            required
                                            onChange={(event) => setReminderTime(event.target.value)}
                                        />
                                    </label>
                                </div>
                            </div>

                            <div className="yk-reminder-field">
                                <label htmlFor="yk-reminders-form-related">Related content <span className="yk-optional">· Optional</span></label>
                                <p>Leave this empty for a standalone reminder.</p>
                                <div className="yk-reminder-related-select">
                                    <ReminderIcon name="link" size={19} />
                                    <select
                                        id="yk-reminders-form-related"
                                        value={reminderContentId}
                                        disabled={sortedContent.length === 0 && !reminderContentId}
                                        onChange={(event) => setReminderContentId(event.target.value)}
                                    >
                                        <option value="" disabled={Boolean(editingReminder?.contentId)}>
                                            {editingReminder?.contentId ? "Keep existing linked content" : "No linked content · standalone reminder"}
                                        </option>
                                        {editingReminder?.contentId && !sortedContent.some((item) => item._id === editingReminder.contentId) && (
                                            <option value={editingReminder.contentId}>Previously linked content</option>
                                        )}
                                        {sortedContent.map((item) => (
                                            <option value={item._id} key={item._id}>
                                                {item.title.trim() || "Untitled resource"}
                                            </option>
                                        ))}
                                    </select>
                                    {reminderContentId && (
                                        <button
                                            type="button"
                                            aria-label="Remove related content"
                                            disabled={isSaving || Boolean(editingReminder?.contentId)}
                                            title={editingReminder?.contentId ? "The current API does not support unlinking an existing reminder" : "Remove related content"}
                                            onClick={() => setReminderContentId("")}
                                        >
                                            ×
                                        </button>
                                    )}
                                    <span className="yk-related-chevron" aria-hidden="true">⌄</span>
                                </div>
                            </div>

                            {formError && <p className="yk-modal-error" role="alert">{formError}</p>}

                            <div className="yk-reminder-form-actions">
                                <button type="submit" className="yk-primary-action" disabled={isSaving}>
                                    <ReminderIcon name="bell" size={17} />
                                    {isSaving ? "Saving reminder…" : editingReminder ? "Save changes" : "Create reminder"}
                                </button>
                                <button type="button" className="yk-secondary-action" disabled={isSaving} onClick={resetForm}>
                                    Cancel
                                </button>
                            </div>

                            <p className="yk-reminder-footnote yk-reminder-form-footnote">
                                <ReminderIcon name="bell" size={16} />
                                Browser notifications are optional. You can always review missed reminders inside Yakja.
                            </p>
                        </form>
                    </section>
                </div>
            )}

            {pendingAction && (
                <div
                    className="yk-modal-backdrop yk-reminder-confirm-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && activeActionId === null) setPendingAction(null);
                    }}
                >
                    <section
                        className={`yk-reminder-confirm-modal${pendingAction.action === "complete" ? " is-complete" : " is-cancel"}`}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="yk-reminders-confirm-title"
                    >
                        <button
                            type="button"
                            className="yk-modal-close yk-reminder-confirm-close"
                            aria-label="Close confirmation"
                            disabled={activeActionId !== null}
                            onClick={() => setPendingAction(null)}
                        >
                            ×
                        </button>

                        <div className="yk-reminder-confirm-icon" aria-hidden="true">
                            {pendingAction.action === "complete"
                                ? <ReminderIcon name="check" size={35} />
                                : <ReminderIcon name="close" size={35} />}
                        </div>

                        <h2 id="yk-reminders-confirm-title">
                            {pendingAction.action === "complete" ? "Mark as done?" : "Cancel this reminder?"}
                        </h2>
                        <p className="yk-reminder-confirm-reminder-title">{pendingAction.reminder.title}</p>
                        <p className="yk-reminder-confirm-copy">
                            {pendingAction.action === "complete"
                                ? "This reminder will be removed from your active reminders."
                                : "This reminder will stop appearing in your active reminders."}
                            <br />
                            This action cannot be undone.
                        </p>

                        <div className="yk-reminder-confirm-actions">
                            <button
                                type="button"
                                className="yk-reminder-confirm-keep"
                                disabled={activeActionId !== null}
                                onClick={() => setPendingAction(null)}
                            >
                                Keep reminder
                            </button>
                            <button
                                type="button"
                                className="yk-reminder-confirm-commit"
                                disabled={activeActionId !== null}
                                onClick={() => void handleReminderAction(pendingAction.reminder, pendingAction.action)}
                            >
                                {activeActionId === pendingAction.reminder._id
                                    ? "Working…"
                                    : pendingAction.action === "complete"
                                        ? <><ReminderIcon name="check" size={16} /> Mark as done</>
                                        : <><ReminderIcon name="close" size={16} /> Cancel reminder</>}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </section>
    );
}


type ReminderCardProps = {
    reminder: Reminder;
    contentTitle?: string;
    isBusy: boolean;
    activeActionId: string | null;
    onEdit: (reminder: Reminder) => void;
    onAction: (reminder: Reminder, action: ReminderAction) => void;
    onViewContent: (contentId: string) => void;
};

function ReminderCard({
    reminder,
    contentTitle,
    isBusy,
    activeActionId,
    onEdit,
    onAction,
    onViewContent,
}: ReminderCardProps) {
    const isMissed = reminder.status === "due";

    return (
        <article className={`yk-reminder-card${isMissed ? " is-missed" : " is-upcoming"}`}>
            <div className="yk-reminder-card-icon" aria-hidden="true">
                <ReminderIcon name="bell" size={22} />
            </div>

            <div className="yk-reminder-card-main">
                <h3>{reminder.title}</h3>
                {reminder.note && <p className="yk-reminder-card-note">{reminder.note}</p>}
                {reminder.contentId && (
                    <div className="yk-reminder-card-related">
                        <p className="yk-reminder-card-link">
                            <ReminderIcon name="link" size={15} />
                            <span>
                                Linked to{" "}
                                <button
                                    type="button"
                                    className="yk-reminder-linked-title"
                                    onClick={() => onViewContent(reminder.contentId!)}
                                    aria-label={`Open linked content: ${contentTitle || reminder.title}`}
                                >
                                    {contentTitle || "saved content"}
                                </button>
                            </span>
                        </p>
                    </div>
                )}
                {!reminder.contentId && <p className="yk-reminder-card-standalone">Standalone reminder</p>}
            </div>

            <div className="yk-reminder-card-time">
                <span className={`yk-reminder-status${isMissed ? " is-missed" : " is-upcoming"}`}>
                    {isMissed ? "MISSED" : "UPCOMING"}
                </span>
                <p><ReminderIcon name="calendar" size={16} />{formatReminderDate(reminder.reminderAt)}</p>
            </div>

            <div className="yk-reminder-card-actions">
                <button
                    type="button"
                    className="yk-reminder-action yk-reminder-action-edit"
                    disabled={isBusy}
                    onClick={() => onEdit(reminder)}
                >
                    <ReminderIcon name="edit" size={17} />
                    Edit
                </button>
                <button
                    type="button"
                    className="yk-reminder-action yk-reminder-action-complete"
                    disabled={isBusy}
                    onClick={() => onAction(reminder, "complete")}
                >
                    <ReminderIcon name="check" size={18} />
                    {activeActionId === reminder._id ? "Working…" : "Mark done"}
                </button>
                <button
                    type="button"
                    className="yk-reminder-action yk-reminder-action-cancel"
                    disabled={isBusy}
                    onClick={() => onAction(reminder, "cancel")}
                >
                    <ReminderIcon name="close" size={17} />
                    Cancel
                </button>
            </div>
        </article>
    );
}
