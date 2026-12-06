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

/**
 * Opening YES price in basis points. Placeholder line averages until the Historical
 * Service Performance feed gives per-train rates; the market moves it from there.
 */
export function seedPriceBps(route: Route, stdLocal: string): number {
  const { dow, minutes } = londonParts(stdLocal);
  const peak = isWeekday(dow) && (between(minutes, "06:30", "09:00") || between(minutes, "17:00", "19:00"));
  void route;
  return peak ? 3000 : 2000;
}
