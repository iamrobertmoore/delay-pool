// Trains opened on request: any direct train between two National Rail stations,
// found on the live departure board and checked again before its market is created.

import type { BoardService, RailSource } from "./darwin.js";
import type { TrainMarketSpec } from "./market-name.js";
import { hhmm, isSet, londonToUnix } from "./time.js";

export interface TrainRequest {
  from: string;
  to: string;
  rid: string;
}

export interface RequestRules {
  /** Cover must close at least this long before departure. Default 20 min. */
  minLeadSec?: number;
  /** A train already forecast this many minutes late, or more, is refused. Default 2. */
  suspendMin?: number;
  thresholdMin?: number;
}

export const isCrs = (s: unknown): s is string => typeof s === "string" && /^[A-Z]{3}$/.test(s);
export const isRid = (s: unknown): s is string => typeof s === "string" && /^\d{15}$/.test(s);

/** Direct trains from `from` calling at `to`, departing in the next four hours (two board reads). */
export async function upcomingTrains(rail: RailSource, from: string, to: string): Promise<BoardService[]> {
  const seen = new Map<string, BoardService>();
  for (const [off, win] of [[0, 120], [119, 120]] as const) {
    for (const s of await rail.departures(from, to, off, win)) seen.set(s.rid, s);
  }
  return [...seen.values()].sort((a, b) => a.std.localeCompare(b.std));
}

/** Minutes a board entry is forecast late at departure; Infinity for a non-time estimate such as "Delayed". */
export function forecastDelayMin(svc: BoardService): number {
  if (!svc.etd) return 0;
  if (!/^\d{4}-\d{2}-\d{2}T/.test(svc.etd)) return /on time/i.test(svc.etd) ? 0 : Infinity;
  if (!isSet(svc.etd)) return 0;
  return Math.round((londonToUnix(svc.etd) - londonToUnix(svc.std)) / 60);
}

export type Verdict = { ok: true; spec: TrainMarketSpec; closesAt: number } | { ok: false; reason: string };

/** Whether one board entry can be opened for cover now. */
export function checkTrain(req: TrainRequest, svc: BoardService | undefined, nowUnix: number, rules: RequestRules = {}): Verdict {
  if (!svc) return { ok: false, reason: "That train is not on the live board as a direct train between these stations." };
  if (svc.isCancelled) return { ok: false, reason: "That train is cancelled." };
  if (svc.atd && isSet(svc.atd)) return { ok: false, reason: "That train has already left." };
  const closesAt = londonToUnix(svc.std);
  const lead = rules.minLeadSec ?? 20 * 60;
  if (closesAt - nowUnix < lead) return { ok: false, reason: `Cover closes ${Math.round(lead / 60)} minutes before departure for a new train. Pick a later one.` };
  if (closesAt - nowUnix > 4 * 3600 + 300) return { ok: false, reason: "Trains open up to four hours before they leave." };
  const late = forecastDelayMin(svc);
  if (late >= (rules.suspendMin ?? 2)) return { ok: false, reason: "Live data already forecasts that train late, so cover on it is not sold." };
  return { ok: true, closesAt, spec: { from: req.from, to: req.to, std: hhmm(svc.std), thresholdMin: rules.thresholdMin ?? 5, rid: req.rid } };
}

/** Find the requested train on the live board and check it. */
export async function findTrain(rail: RailSource, req: TrainRequest, nowUnix: number, rules: RequestRules = {}): Promise<Verdict> {
  if (!isCrs(req.from) || !isCrs(req.to)) return { ok: false, reason: "Pick both stations from the list." };
  if (req.from === req.to) return { ok: false, reason: "Pick two different stations." };
  if (!isRid(req.rid)) return { ok: false, reason: "Unknown train." };
  const list = await upcomingTrains(rail, req.from, req.to);
  return checkTrain(req, list.find((s) => s.rid === req.rid), nowUnix, rules);
}
