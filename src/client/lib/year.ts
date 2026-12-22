import { MAX_YEAR, MIN_YEAR } from "@shared/constants";

// The year typed into an admin field, or null unless it is a whole number the
// server accepts.
export function parseYear(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const year = Number(trimmed);
  return year >= MIN_YEAR && year <= MAX_YEAR ? year : null;
}
