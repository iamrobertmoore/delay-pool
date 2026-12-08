import { findTrain, isWhitstableRoute, marketIdFor, openOne, seedPriceBps, trainKey } from "@delay-pool/rail-resolver";
import { getBoard, SUSPEND_MIN } from "@/lib/server/board";
import { authority, chain } from "@/lib/server/chain";
import { HttpError, handle, json, limit } from "@/lib/server/http";
import { LIQUIDITY, RESERVE_SOL, anyTrainEnabled, clientIp, dailyCap, openedOnRequestToday } from "@/lib/server/anytrain";
import { isStation } from "@/lib/stations";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Open cover on one train somebody asked for. The train is checked again against the live
 * board, and its market address comes from the train itself, so two people asking at once
 * get the same market.
 */
export const POST = handle(async (req: Request) => {
  if (!anyTrainEnabled()) throw new HttpError(404, "not available");
  const body = (await req.json().catch(() => ({}))) as { from?: string; to?: string; rid?: string };
  const { from, to, rid } = body;
  if (!isStation(from) || !isStation(to)) throw new HttpError(400, "Pick both stations from the list.");
  if (isWhitstableRoute({ from, to })) throw new HttpError(409, "This route is on the Whitstable board above.");
  if (typeof rid !== "string" || !/^\d{15}$/.test(rid)) throw new HttpError(400, "Unknown train.");

  // Already open: hand it back, whoever opened it.
  const found = await getBoard();
  const had = found.board.rows.find((r) => r.rid === rid && r.from === from && r.to === to);
  if (had) return json({ market: had.market, row: had });

  limit(`open:${clientIp(req)}`, 6, 10 * 60_000);
  const now = Math.floor(Date.now() / 1000);
  const v = await findTrain(chain().rail, { from, to, rid }, now, { suspendMin: SUSPEND_MIN });
  if (!v.ok) throw new HttpError(409, v.reason);
  if (openedOnRequestToday(found.markets) >= dailyCap()) throw new HttpError(429, `Today's ${dailyCap()} trains opened on request are all taken. Try again tomorrow.`);
  const sol = (await chain().conn.getBalance(authority(), "confirmed")) / 1e9;
  if (sol < RESERVE_SOL) throw new HttpError(503, "Opening new trains is paused while the operator tops up. Trains already open still work.");

  const seed = seedPriceBps(found.board.stats.record.routes?.[`${from}>${to}`] ?? { late: 0, n: 0 });
  const r = await openOne(chain().client, v.spec, v.closesAt, seed, LIQUIDITY, marketIdFor(authority(), trainKey(v.spec)));
  console.log(`open on request: ${from}>${to} ${v.spec.std} ${rid} -> ${r.market} ${r.skipped ?? r.signature}`);
  // The new market can take a moment to show in the program's account list; the page needs
  // its row to show the slip, so read again a couple of times before giving up.
  let row;
  for (let i = 0; i < 3 && !row; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 1500));
    row = (await getBoard(true)).board.rows.find((x) => x.market === r.market);
  }
  return json({ market: r.market, row, signature: r.signature });
});
