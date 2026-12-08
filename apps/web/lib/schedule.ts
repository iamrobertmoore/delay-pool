// When cover opens, for the board's "opening later" list. Mirrors the job's rule in
// packages/rail-resolver/src/policy.ts (commuterTrains) and pmamm.ts (openMarkets):
// one train an hour per direction, opened when it comes within four hours of departure.
// Client-safe: no chain or Node imports.

export type Direction = "up" | "down";

/** Cover windows in minutes after midnight, UK time; start inclusive, end exclusive for display. */
export function coverWindow(dir: Direction, weekday: boolean): [number, number] {
  if (!weekday) return [8 * 60, 20 * 60];
  return dir === "up" ? [5 * 60 + 30, 10 * 60] : [16 * 60, 21 * 60];
}

export const LEAD_MIN = 240;
/** The job will not open a train leaving within 20 minutes. */
export const MIN_LEAD_MIN = 20;

export interface Slot {
  /** "today" or "tomorrow" */
  day: "today" | "tomorrow";
  /** First and last minute of the departure hour slot, e.g. 17:00 and 17:59. */
  from: number;
  to: number;
  /**
   * When its train starts to open for cover, minutes after midnight on the slot's day (may be
   * negative: the evening before). The train opens four hours before its own departure, so
   * anywhere from `opensAt` to `opensBy`.
   */
  opensAt: number;
  opensBy: number;
}

export const hm = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * Departure-hour slots in this direction that have no market yet and will get one later.
 * `taken` holds the hours (0..23) that already have a train with cover today.
 * A slot whose opening time passed more than `graceMin` ago is left out: no train ran
 * in that hour, or the day's cap was reached.
 */
export function laterSlots(
  dir: Direction,
  now: { minutes: number; weekday: boolean; tomorrowWeekday: boolean },
  taken: Set<number>,
  graceMin = 15,
): Slot[] {
  const out: Slot[] = [];
  const [a, b] = coverWindow(dir, now.weekday);
  for (let h = Math.floor(a / 60); h * 60 < b; h++) {
    const from = Math.max(a, h * 60);
    const to = Math.min(b - 1, h * 60 + 59);
    if (taken.has(h)) continue;
    if (to - now.minutes < MIN_LEAD_MIN) continue;
    const opensAt = from - LEAD_MIN;
    const opensBy = to + 1 - LEAD_MIN;
    if (opensBy < now.minutes - graceMin) continue;
    out.push({ day: "today", from, to, opensAt, opensBy });
  }
  if (out.length) return out;
  // Nothing more today: the first slot tomorrow.
  const [ta] = coverWindow(dir, now.tomorrowWeekday);
  const h = Math.floor(ta / 60);
  return [{ day: "tomorrow", from: ta, to: h * 60 + 59, opensAt: ta - LEAD_MIN, opensBy: h * 60 + 60 - LEAD_MIN }];
}

/** Now in the UK: minutes after midnight and whether today and tomorrow are weekdays. */
export function ukNow(at = Date.now()) {
  const parts = (t: number) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date(t))
        .map((p) => [p.type, p.value]),
    );
  const p = parts(at);
  const wk = (d: string) => !["Sat", "Sun"].includes(d);
  return { minutes: Number(p.hour) * 60 + Number(p.minute), weekday: wk(p.weekday!), tomorrowWeekday: wk(parts(at + 86_400_000).weekday!) };
}
