export const TABS = ["history", "year"] as const;
export const ADMIN_TABS = ["history", "data"] as const;

// Years accepted for titles and history entries.
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

export type Tab = (typeof TABS)[number];
export type AdminTab = (typeof ADMIN_TABS)[number];
