import "server-only";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { i80f48ToNumber, priceFromReserves } from "@pm-amm/sdk/math";
import { decide, isSet, lateRecords, londonToUnix, recentTrainMarkets, routeRecords, runDate, settlementKey, type AuthorityLog, type TrainMarket } from "@delay-pool/rail-resolver";
import { authority, chain } from "./chain";
import { countsOf } from "../counts";
import { type Board, type BoardRow } from "../types";
import { stationName } from "../stations";
import { anyTrainEnabled, dailyCap, openedOnRequestToday } from "./anytrain";

const TTL_MS = 20_000;
/** Forecast delay, in minutes, at which cover stops being sold before departure. */
export const SUSPEND_MIN = 2;
let memo: { at: number; board: Board; markets: TrainMarket[] } | null = null;
const settlementCache = new Map<string, BoardRow["settlement"]>();

/**
 * Current YES price. The program's accrual shrinks both reserves with L_eff at a
 * constant price, so the live price is the one implied at the last accrual:
 * P = Phi((y - x) / L_eff(last_accrual_ts)). Using L_eff(now) with stale reserves
 * would drift the price towards 0 or 1 as departure nears.
 */
export function priceOf(m: TrainMarket, nowUnix: number): number | null {
  const end = m.account.endTs.toNumber();
  if (end - nowUnix <= 0 || m.account.resolved) return null;
  const left = Math.max(1, end - m.account.lastAccrualTs.toNumber());
  const lEff = i80f48ToNumber(m.account.lZero) * Math.sqrt(left);
  return priceFromReserves(i80f48ToNumber(m.account.reserveYes), i80f48ToNumber(m.account.reserveNo), lEff);
}

async function settlementOf(m: TrainMarket, log: AuthorityLog | null): Promise<BoardRow["settlement"]> {
  const key = m.address.toBase58();
  if (settlementCache.has(key)) return settlementCache.get(key);
  // Usually already in the authority scan; only look the market up on its own if not.
  const known = log?.settlements.get(settlementKey(m.spec.from, m.spec.to, m.spec.rid));
  if (known) {
    settlementCache.set(key, known);
    return known;
  }
  const sigs = await chain().conn.getSignaturesForAddress(m.address, { limit: 20 });
  const hit = sigs.find((s) => s.memo && s.memo.includes("DelayPool") && !s.err);
  if (!hit) return undefined;
  const memoText = hit.memo!.replace(/^\[\d+\]\s*/, "");
  const out = { signature: hit.signature, memo: memoText, at: hit.blockTime ?? null };
  settlementCache.set(key, out);
  return out;
}

const hm = (t?: string | null) => (t && isSet(t) ? t.slice(11, 16) : undefined);

async function liveOf(m: TrainMarket, now: number): Promise<BoardRow["live"]> {
  try {
    const svc = await chain().rail.service(m.spec.rid, m.spec);
    if (!svc) return { status: "No live data" };
    const o = decide(m.spec, svc, now);
    const dest = svc.locations.find((l, i) => l.crs === m.spec.to && i > svc.locations.findIndex((x) => x.crs === m.spec.from));
    const origin = svc.locations.find((l) => l.crs === m.spec.from);
    const sta = dest?.sta && isSet(dest.sta) ? dest.sta : undefined;
    if (o.kind === "cancelled") return { status: `Cancelled at ${o.at}`, cancelled: true };
    if (o.kind === "late" || o.kind === "on_time") {
      const min = Math.floor(o.delaySec / 60);
      return { status: min >= 1 ? `Arrived ${hm(o.actual)}, ${min} min late` : `Arrived ${hm(o.actual)}, on time`, delayMin: min, ata: hm(o.actual), sta: hm(sta) };
    }
    // Not arrived: show expected arrival if Darwin forecasts one.
    const eta = dest?.eta && isSet(dest.eta) ? dest.eta : undefined;
    const departed = origin?.atd && isSet(origin.atd);
    if (eta && sta) {
      const d = Math.round((londonToUnix(eta) - londonToUnix(sta)) / 60);
      const lead = departed ? "On its way" : "Expected";
      return { status: d >= 1 ? `${lead}, due ${hm(eta)} (${d} min late)` : `${lead}, due ${hm(sta)} on time`, delayMin: Math.max(0, d), eta: hm(eta), sta: hm(sta) };
    }
    return { status: departed ? "On its way" : `Due ${hm(sta) ?? "?"}`, sta: hm(sta) };
  } catch {
    return { status: "Live data unavailable" };
  }
}

// The public devnet RPC rate-limits bursts. Share one read between concurrent callers,
// and if a refresh fails, keep serving the last good board for up to STALE_MS.
const STALE_MS = 10 * 60_000;
let inflight: Promise<{ at: number; board: Board; markets: TrainMarket[] }> | null = null;

export async function getBoard(force = false): Promise<{ board: Board; markets: TrainMarket[] }> {
  if (!force && memo && Date.now() - memo.at < TTL_MS) return memo;
  if (!force && inflight) return inflight;
  const run = readBoard();
  if (!force) inflight = run;
  try {
    return await run;
  } catch (e) {
    if (!force && memo && Date.now() - memo.at < STALE_MS) return memo;
    throw e;
  } finally {
    if (inflight === run) inflight = null;
  }
}

/**
 * A fresh read for a market this instance has not seen (a train opened on request a
 * moment ago, on another instance). At most one forced read every 5 s.
 */
let lastForced = 0;
export async function getBoardFresh(): Promise<{ board: Board; markets: TrainMarket[] }> {
  if (Date.now() - lastForced < 5_000) return getBoard();
  lastForced = Date.now();
  return getBoard(true);
}

async function readBoard():Promise<{ at: number; board: Board; markets: TrainMarket[] }> {
  const { conn, client } = chain();
  const now = Math.floor(Date.now() / 1000);
  const { markets, log } = await recentTrainMarkets(client, authority(), 0);
  // Today and yesterday only, UK date.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const yest = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(Date.now() - 86_400_000));
  const recent = markets.filter((m) => [today, yest].includes(runDate(m.spec.rid)));

  // Pool results keyed by train; a pool whose result is exactly zero sold no cover.
  const poolNet = new Map((log?.pools ?? []).map((p) => [settlementKey(p.from, p.to, p.rid), p.net]));
  const coverOf = (m: TrainMarket): BoardRow["cover"] => {
    const net = poolNet.get(settlementKey(m.spec.from, m.spec.to, m.spec.rid));
    return net === undefined ? undefined : Math.abs(net) >= 0.005 ? "held" : "none";
  };
  const vaults = recent.map((m) => client.marketVault(m.address));
  const vaultInfos = vaults.length ? await conn.getMultipleParsedAccounts(vaults) : { value: [] };

  const rows: BoardRow[] = await Promise.all(
    recent.map(async (m, i): Promise<BoardRow> => {
      const resolved = m.account.resolved;
      const yesWon = resolved && m.account.winningSide === 1;
      const closed = m.account.endTs.toNumber() <= now;
      const live = resolved ? undefined : await liveOf(m, now);
      // Nobody can buy cover on a delay that is already forecast: once live data shows
      // the train running SUSPEND_MIN or more late, or cancelled, the train closes early.
      const suspended = !resolved && !closed && !!live && (!!live.cancelled || (live.delayMin ?? 0) >= SUSPEND_MIN);
      const state: BoardRow["state"] = resolved ? (yesWon ? "late" : "on_time") : closed || suspended ? "closed" : "open";
      const info = vaultInfos.value[i] as { data?: { parsed?: { info?: { tokenAmount?: { uiAmount?: number } } } } } | null;
      return {
        market: m.address.toBase58(),
        from: m.spec.from,
        to: m.spec.to,
        fromName: stationName(m.spec.from),
        toName: stationName(m.spec.to),
        std: m.spec.std,
        date: runDate(m.spec.rid),
        rid: m.spec.rid,
        thresholdMin: m.spec.thresholdMin,
        closesAt: m.account.endTs.toNumber(),
        state,
        price: priceOf(m, now),
        openPrice: m.account.initialPriceBps ? m.account.initialPriceBps / 10_000 : 0.5,
        pool: info?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0,
        live,
        suspended: suspended || undefined,
        settlement: resolved ? await settlementOf(m, log) : undefined,
        cover: resolved ? coverOf(m) : undefined,
      };
    }),
  );
  // Two job runs once raced and opened the same train twice (7 Dec, 18:25 from St Pancras);
  // the job now refuses that. Show one row per train: the one holding more in its pool.
  const byTrain = new Map<string, BoardRow>();
  for (const r of rows) {
    const k = `${r.rid}|${r.from}|${r.to}|${r.thresholdMin}`;
    const had = byTrain.get(k);
    if (!had || r.pool > had.pool) byTrain.set(k, r);
  }
  const shown = [...byTrain.values()].sort((a, b) => (a.date + a.std).localeCompare(b.date + b.std));
  // The latest payout from any day, so the board can always point to one.
  const paid = markets
    .filter((m) => m.account.resolved && m.account.winningSide === 1 && coverOf(m) === "held")
    .sort((a, b) => b.account.endTs.toNumber() - a.account.endTs.toNumber())[0];
  const paidSettlement = paid ? await settlementOf(paid, log) : undefined;
  const record = { ...lateRecords(log?.settlements.values() ?? []), routes: routeRecords(log?.settlements.values() ?? []) };
  const board: Board = {
    generatedAt: now,
    authority: authority().toBase58(),
    rows: shown,
    lastPayout: paid && {
      from: paid.spec.from,
      to: paid.spec.to,
      fromName: stationName(paid.spec.from),
      toName: stationName(paid.spec.to),
      std: paid.spec.std,
      date: runDate(paid.spec.rid),
      memo: paidSettlement?.memo,
      signature: paidSettlement?.signature,
    },
    stats: { ...countsOf(markets, log), openPool: rows.filter((r) => r.state === "open").reduce((s, r) => s + r.pool, 0), record },
    anyTrain: anyTrainEnabled() ? { dailyCap: dailyCap(), openedToday: openedOnRequestToday(markets) } : undefined,
  };
  memo = { at: Date.now(), board, markets };
  return memo;
}

export function yesAta(market: TrainMarket, owner: Parameters<typeof getAssociatedTokenAddressSync>[1]) {
  return getAssociatedTokenAddressSync(market.account.yesMint, owner);
}
