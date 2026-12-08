import { checkTrain, forecastDelayMin, isWhitstableRoute, runDate, seedPriceBps, upcomingTrains, type BoardService } from "@delay-pool/rail-resolver";
import { getBoard, SUSPEND_MIN } from "@/lib/server/board";
import { chain } from "@/lib/server/chain";
import { HttpError, handle, json, limit } from "@/lib/server/http";
import { anyTrainEnabled, clientIp } from "@/lib/server/anytrain";
import { isStation, stationName } from "@/lib/stations";
import type { OfferedTrain, TrainsReply } from "@/lib/types";

export const dynamic = "force-dynamic";

// One board read per route every 30 s at most, however many people ask.
const cache = new Map<string, { at: number; list: BoardService[] }>();

/** The next direct trains between two stations, each with its price for cover. */
export const GET = handle(async (req: Request) => {
  if (!anyTrainEnabled()) throw new HttpError(404, "not available");
  limit(`trains:${clientIp(req)}`, 30, 60_000);
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!isStation(from) || !isStation(to)) throw new HttpError(400, "Pick both stations from the list.");
  if (from === to) throw new HttpError(400, "Pick two different stations.");
  if (isWhitstableRoute({ from, to })) throw new HttpError(409, "This route is on the Whitstable board above.");

  const key = `${from}>${to}`;
  let hit = cache.get(key);
  if (!hit || Date.now() - hit.at > 30_000) {
    hit = { at: Date.now(), list: await upcomingTrains(chain().rail, from, to) };
    cache.set(key, hit);
  }
  const { board } = await getBoard();
  const record = board.stats.record.routes?.[key];
  const opensAt = seedPriceBps(record ?? { late: 0, n: 0 }) / 10_000;
  const now = Math.floor(Date.now() / 1000);
  const trains: OfferedTrain[] = hit.list.slice(0, 12).map((s) => {
    const row = board.rows.find((r) => r.rid === s.rid && r.from === from && r.to === to);
    const v = checkTrain({ from, to, rid: s.rid }, s, now, { suspendMin: SUSPEND_MIN });
    return {
      rid: s.rid,
      std: s.std.slice(11, 16),
      date: runDate(s.rid),
      closesAt: v.ok ? v.closesAt : 0,
      platform: s.platform ?? null,
      forecastLate: Math.max(0, Math.min(99, forecastDelayMin(s))),
      market: row?.market,
      state: row?.state,
      price: row ? row.price : v.ok ? opensAt : null,
      reason: row ? undefined : v.ok ? undefined : v.reason,
    };
  });
  const reply: TrainsReply = { from, to, fromName: stationName(from), toName: stationName(to), record, opensAt, trains };
  return json(reply);
});
