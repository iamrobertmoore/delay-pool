import type { CallingPoint, ServiceDetails } from "./darwin.js";
import { isSet, londonToUnix } from "./time.js";

/** What a market on one train asks: did it reach `to` at least `thresholdMin` late, or not at all? */
export interface TrainQuestion {
  from: string;
  to: string;
  thresholdMin: number;
}

export type Outcome =
  | { kind: "late"; side: "yes"; delaySec: number; scheduled: string; actual: string }
  | { kind: "on_time"; side: "no"; delaySec: number; scheduled: string; actual: string }
  | { kind: "cancelled"; side: "yes"; at: string | null }
  | { kind: "pending"; reason: string }
  | { kind: "needs_review"; reason: string };

/** How long after the scheduled arrival we wait for an actual time before asking a human. */
export const REVIEW_AFTER_SEC = 4 * 3600;

function findStop(locs: CallingPoint[], crs: string, after = -1): number {
  return locs.findIndex((l, i) => i > after && l.crs === crs);
}

/**
 * Decide a train market from Darwin service details.
 * Rule (also shown on the page): the market pays YES if the train reaches `to`
 * `thresholdMin` minutes or more after its scheduled arrival, or if it is cancelled
 * anywhere between `from` and `to`. Otherwise NO. Times are to the second.
 */
export function decide(q: TrainQuestion, svc: ServiceDetails, nowUnix: number): Outcome {
  const locs = svc.locations;
  const i = findStop(locs, q.from);
  const j = findStop(locs, q.to, i);
  if (i < 0 || j < 0) return { kind: "needs_review", reason: `service does not call at ${q.from} then ${q.to}` };

  const leg = locs.slice(i, j + 1);
  const cancelled = leg.find((l) => l.isCancelled);
  if (cancelled) return { kind: "cancelled", side: "yes", at: cancelled.crs ?? cancelled.tiploc };

  const dest = locs[j]!;
  if (!isSet(dest.sta)) return { kind: "needs_review", reason: `no scheduled arrival at ${q.to}` };
  const sta = londonToUnix(dest.sta);

  if (isSet(dest.ata)) {
    const delaySec = londonToUnix(dest.ata) - sta;
    const late = delaySec >= q.thresholdMin * 60;
    return late
      ? { kind: "late", side: "yes", delaySec, scheduled: dest.sta, actual: dest.ata }
      : { kind: "on_time", side: "no", delaySec, scheduled: dest.sta, actual: dest.ata };
  }

  // No actual yet. If it is already past the threshold with no arrival, the outcome is
  // still YES once it lands, but we only settle on a reported time.
  if (nowUnix > sta + REVIEW_AFTER_SEC) return { kind: "needs_review", reason: "no actual arrival reported" };
  return { kind: "pending", reason: "not arrived yet" };
}

/** Plain-English evidence line, written on-chain beside the settlement. */
export function evidence(q: TrainQuestion, rid: string, o: Outcome): string {
  const route = `${q.from}>${q.to}`;
  switch (o.kind) {
    case "late":
    case "on_time": {
      const m = Math.floor(Math.abs(o.delaySec) / 60);
      const s = Math.abs(o.delaySec) % 60;
      const sign = o.delaySec < 0 ? "-" : "+";
      return `DelayPool ${route} rid ${rid}: due ${o.scheduled.slice(11, 19)} arrived ${o.actual.slice(11, 19)} (${sign}${m}m${String(s).padStart(2, "0")}s), threshold ${q.thresholdMin}m: ${o.side.toUpperCase()}. Source: National Rail Darwin`;
    }
    case "cancelled":
      return `DelayPool ${route} rid ${rid}: cancelled at ${o.at ?? "?"}: YES. Source: National Rail Darwin`;
    default:
      return `DelayPool ${route} rid ${rid}: ${o.kind}`;
  }
}
