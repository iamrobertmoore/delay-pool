// Which trains get a market, and the opening price. Markets cost about 0.028 SOL each
// to open (mostly token metadata the pm-AMM program always creates), so we cover the
// trains commuters actually ride rather than every train on the line.

import type { Route } from "./pmamm.js";
import { londonToUnix } from "./time.js";

export const WHITSTABLE_ROUTES: Route[] = [
  { from: "WHI", to: "VIC" },
  { from: "WHI", to: "STP" },
  { from: "VIC", to: "WHI" },
  { from: "STP", to: "WHI" },
];

function londonParts(stdLocal: string): { dow: number; minutes: number } {
  const dow = new Date(londonToUnix(stdLocal.slice(0, 10) + "T12:00:00") * 1000).getUTCDay();
  const minutes = Number(stdLocal.slice(11, 13)) * 60 + Number(stdLocal.slice(14, 16));
  return { dow, minutes };
}

const isWeekday = (dow: number) => dow >= 1 && dow <= 5;
const between = (m: number, a: string, b: string) => {
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  return m >= toMin(a) && m <= toMin(b);
};

/** Weekdays: up trains to London in the morning, down trains home in the afternoon and evening. Weekends: daytime. */
export function commuterTrains(route: Route, stdLocal: string): boolean {
  const { dow, minutes } = londonParts(stdLocal);
  const toLondon = route.from === "WHI";
  if (isWeekday(dow)) return toLondon ? between(minutes, "05:30", "10:00") : between(minutes, "16:00", "21:00");
  return between(minutes, "08:00", "20:00");
}

/** How often trains in one direction have run late, from our own settlements. */
export interface LateRecord {
  late: number;
  n: number;
}

/** Prior for the opening price: 3 late in 10, so a route with no history opens at 30%. */
const PRIOR_LATE = 3;
const PRIOR_N = 10;

/**
 * Late record per direction, read from the settlement memos the job writes on-chain
 * (`DelayPool WHI>VIC rid ...: ... YES` means late or cancelled). "up" is to London.
 */
export function lateRecords(settlements: Iterable<{ memo: string }>): { up: LateRecord; down: LateRecord } {
  const out = { up: { late: 0, n: 0 }, down: { late: 0, n: 0 } };
  for (const [key, rec] of Object.entries(routeRecords(settlements))) {
    const [from, to] = key.split(">") as [string, string];
    if (!isWhitstableRoute({ from, to })) continue;
    const side = from === "WHI" ? out.up : out.down;
    side.n += rec.n;
    side.late += rec.late;
  }
  return out;
}

/** The scheduled job's own routes. Trains opened on request can run between any other pair of stations. */
export function isWhitstableRoute(route: Route): boolean {
  return WHITSTABLE_ROUTES.some((r) => r.from === route.from && r.to === route.to);
}

/** Late record for every route that has settled at least once, keyed "FROM>TO". */
export function routeRecords(settlements: Iterable<{ memo: string }>): Record<string, LateRecord> {
  const out: Record<string, LateRecord> = {};
  for (const { memo } of settlements) {
    const m = /^DelayPool ([A-Z]{3})>([A-Z]{3}) rid \d{15}: .*: (YES|NO)\b/.exec(memo);
    if (!m) continue;
    const rec = (out[`${m[1]}>${m[2]}`] ??= { late: 0, n: 0 });
    rec.n += 1;
    if (m[3] === "YES") rec.late += 1;
  }
  return out;
}

/**
 * Opening price for a train opened on request: that route's own record, shrunk towards
 * the 30% prior. A Whitstable route uses its direction's record, as the job does.
 */
export function seedFor(route: Route, settlements: Iterable<{ memo: string }>): number {
  const list = [...settlements];
  if (isWhitstableRoute(route)) {
    const r = lateRecords(list);
    return seedPriceBps(route.from === "WHI" ? r.up : r.down);
  }
  return seedPriceBps(routeRecords(list)[`${route.from}>${route.to}`] ?? { late: 0, n: 0 });
}

/**
 * Opening YES price in basis points: the observed late rate in that direction, shrunk
 * towards the prior while there are few settlements, kept between 15% and 60%. The
 * market moves it from there as people buy.
 */
export function seedPriceBps(rec: LateRecord): number {
  const p = (rec.late + PRIOR_LATE) / (rec.n + PRIOR_N);
  return Math.round(Math.min(0.6, Math.max(0.15, p)) * 10_000);
}
