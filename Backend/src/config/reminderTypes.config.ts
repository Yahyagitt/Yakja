export const reminderStatuses = [
    "scheduled",
    "due",
] as const;

export const reminderEmailStatuses = [
    "pending",
    "sending",
    "sent",
    "failed",
] as const;

// These are the only persisted reminder lifecycle states. Completed and cancelled reminders are permanently deleted.
export const activeReminderStatuses = [
    "scheduled",
    "due",
] as const;