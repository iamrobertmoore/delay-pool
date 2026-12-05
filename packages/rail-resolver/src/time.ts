// Darwin reports times as local UK wall-clock strings with no offset,
// e.g. "2026-12-05T14:08:14". "0001-01-01T00:00:00" means "not set".

const UNSET = "0001-01-01T00:00:00";

export function isSet(t: string | null | undefined): t is string {
  return typeof t === "string" && t.length >= 16 && !t.startsWith(UNSET);
}

/** Offset of Europe/London from UTC, in minutes, at the given UTC instant. */
function londonOffsetMinutes(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - utcMs) / 60_000);
}

/** Parse a Darwin local time string into unix seconds (UTC). */
export function londonToUnix(local: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(local);
  if (!m) throw new Error(`bad Darwin time: ${local}`);
  const [, y, mo, d, h, mi, s] = m;
  const naive = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0));
  // Two passes settle the offset across a clock change.
  let utc = naive - londonOffsetMinutes(naive) * 60_000;
  utc = naive - londonOffsetMinutes(utc) * 60_000;
  return Math.floor(utc / 1000);
}

/** "HH:MM" of a Darwin local time string. */
export function hhmm(local: string): string {
  return local.slice(11, 16);
}
