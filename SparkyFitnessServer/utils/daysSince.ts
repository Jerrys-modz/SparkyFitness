/**
 * Whole days between a diary entry's calendar day and the user's today.
 *
 * `food_entries.entry_date` is a DATE — a calendar day, not an instant — so
 * both sides are compared as calendar days. `today` comes from the user's own
 * timezone: someone in UTC+13 logging at 09:00 local is already on tomorrow's
 * UTC date, and deriving "today" from UTC would age that entry by a day and
 * withhold the recency boost.
 *
 * Both days are pinned to midday before subtracting so DST cannot shift the
 * count.
 */
export function daysSince(
  lastUsed: string | null,
  today: string
): number | null {
  if (!lastUsed) return null;
  const day = String(lastUsed).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const then = Date.parse(`${day}T12:00:00Z`);
  const now = Date.parse(`${today}T12:00:00Z`);
  if (!Number.isFinite(then) || !Number.isFinite(now)) return null;
  return Math.max(0, Math.round((now - then) / 86_400_000));
}
