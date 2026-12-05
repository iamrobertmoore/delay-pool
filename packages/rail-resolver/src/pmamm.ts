// The pm-AMM side of the resolver: find our train markets on-chain, open new ones
// from the live departure board, and settle finished ones with the evidence written
// beside the settlement as a memo. Any pm-AMM market named with `encodeMarketName`
// can be settled this way by whoever holds its authority key.

import { ComputeBudgetProgram, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PmAmmClient, randomU48, type MarketAccount } from "@pm-amm/sdk";
import { decide, evidence, type Outcome } from "./outcome.js";
import { encodeMarketName, parseMarketName, type TrainMarketSpec } from "./market-name.js";
import type { RailSource } from "./darwin.js";
import { parsePoolMemo, type PoolResult } from "./memo.js";
import { hhmm, londonToUnix } from "./time.js";

export const PM_AMM_PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const DEVNET_MOCK_USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

export interface TrainMarket {
  address: PublicKey;
  spec: TrainMarketSpec;
  account: MarketAccount;
  name: string;
}

function decodeName(bytes: number[]): string {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(Uint8Array.from(end < 0 ? bytes : bytes.slice(0, end)));
}

export function memoIx(text: string, signer?: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: signer ? [{ pubkey: signer, isSigner: true, isWritable: false }] : [],
    data: Buffer.from(text, "utf8"),
  });
}

/** Every market created by `authority` whose name is a train question. */
export async function listTrainMarkets(client: PmAmmClient, authority: PublicKey): Promise<TrainMarket[]> {
  const filters = [{ memcmp: { offset: 8, bytes: authority.toBase58() } }] as unknown as { dataSize: number }[];
  const all = await client.accounts.market.all(filters);
  const out: TrainMarket[] = [];
  for (const { publicKey, account } of all) {
    const name = decodeName(account.name as unknown as number[]);
    const spec = parseMarketName(name);
    if (spec) out.push({ address: publicKey, spec, account, name });
  }
  return out.sort((a, b) => a.account.endTs.toNumber() - b.account.endTs.toNumber());
}

export interface Route {
  from: string;
  to: string;
}

export interface OpenOptions {
  routes: Route[];
  thresholdMin: number;
  /** Liquidity seeded per market, in collateral units (e.g. 50 = 50 mUSDC). */
  liquidity: number;
  /** YES seed price in bps for a train, from history. */
  seedBps: (route: Route, stdLocal: string) => number;
  /** Only trains whose scheduled departure passes this filter get a market. */
  include?: (route: Route, stdLocal: string) => boolean;
  /** Cap on markets opened in one run. */
  maxNew: number;
  /** Do not open a market closing sooner than this. Program minimum is 300 s. */
  minLeadSec?: number;
  nowUnix?: number;
  dryRun?: boolean;
}

export interface OpenedMarket {
  spec: TrainMarketSpec;
  market?: string;
  signature?: string;
  seedBps: number;
  closesAt: number;
  skipped?: string;
}

/**
 * Open one market per upcoming train on each route. Trading closes at the train's
 * scheduled departure (`end_ts`), so nobody can buy once the train has left.
 */
export async function openMarkets(client: PmAmmClient, rail: RailSource, existing: TrainMarket[], o: OpenOptions): Promise<OpenedMarket[]> {
  const authority = client.walletPubkey();
  const now = o.nowUnix ?? Math.floor(Date.now() / 1000);
  const minLead = o.minLeadSec ?? 20 * 60;
  const have = new Set(existing.map((m) => `${m.spec.rid}|${m.spec.from}|${m.spec.to}|${m.spec.thresholdMin}`));
  const results: OpenedMarket[] = [];
  let opened = 0;

  // Gather every route's next four hours (two board reads each: the board looks at
  // most 4 h ahead), then open in departure order so the daily cap is shared fairly.
  type Svc = Awaited<ReturnType<RailSource["departures"]>>[number];
  const candidates: { route: Route; svc: Svc }[] = [];
  for (const route of o.routes) {
    const seen = new Map<string, Svc>();
    for (const [off, win] of [[0, 120], [119, 120]] as const) {
      for (const s of await rail.departures(route.from, route.to, off, win)) seen.set(s.rid, s);
    }
    for (const svc of seen.values()) candidates.push({ route, svc });
  }
  candidates.sort((a, b) => a.svc.std.localeCompare(b.svc.std));
  {
    for (const { route, svc } of candidates) {
      const std = hhmm(svc.std);
      const spec: TrainMarketSpec = { from: route.from, to: route.to, std, thresholdMin: o.thresholdMin, rid: svc.rid };
      const key = `${spec.rid}|${spec.from}|${spec.to}|${spec.thresholdMin}`;
      const closesAt = londonToUnix(svc.std);
      const seedBps = o.seedBps(route, svc.std);
      if (have.has(key)) continue;
      if (o.include && !o.include(route, svc.std)) continue;
      if (svc.isCancelled) { results.push({ spec, seedBps, closesAt, skipped: "already cancelled" }); continue; }
      if (closesAt - now < minLead) { results.push({ spec, seedBps, closesAt, skipped: "departs too soon" }); continue; }
      if (opened >= o.maxNew) { results.push({ spec, seedBps, closesAt, skipped: "cap reached" }); continue; }
      opened++;
      if (o.dryRun) { results.push({ spec, seedBps, closesAt, skipped: "dry run" }); continue; }

      const marketId = randomU48();
      const market = client.marketPda(marketId);
      const ixs = [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
        await client.ix.initializeMarket({ authority, marketId, endTs: closesAt, name: encodeMarketName(spec), initialPriceBps: seedBps }),
        await client.ix.depositLiquidity({ signer: authority, market, amount: Math.round(o.liquidity * 1e6) }),
      ];
      const signature = await client.sendIxs(ixs);
      have.add(key);
      results.push({ spec, market: market.toBase58(), signature, seedBps, closesAt });
    }
  }
  return results;
}

export interface Settlement {
  market: string;
  name: string;
  outcome: Outcome;
  memo?: string;
  signature?: string;
  error?: string;
}

/** Settle every closed, unsettled train market whose train has arrived (or been cancelled). */
export async function settleDue(
  client: PmAmmClient,
  rail: RailSource,
  markets: TrainMarket[],
  opts: { nowUnix?: number; dryRun?: boolean } = {},
): Promise<Settlement[]> {
  const authority = client.walletPubkey();
  const now = opts.nowUnix ?? Math.floor(Date.now() / 1000);
  const out: Settlement[] = [];
  for (const m of markets) {
    if (m.account.resolved) continue;
    if (m.account.endTs.toNumber() > now) continue; // still trading
    if (!m.account.authority.equals(authority)) continue;
    const base = { market: m.address.toBase58(), name: m.name };
    try {
      const svc = await rail.service(m.spec.rid);
      if (!svc) { out.push({ ...base, outcome: { kind: "needs_review", reason: "Darwin no longer holds this service" } }); continue; }
      const outcome = decide(m.spec, svc, now);
      if (outcome.kind !== "late" && outcome.kind !== "on_time" && outcome.kind !== "cancelled") { out.push({ ...base, outcome }); continue; }
      const memo = evidence(m.spec, m.spec.rid, outcome);
      if (opts.dryRun) { out.push({ ...base, outcome, memo }); continue; }
      const signature = await client.sendIxs([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
        memoIx(memo, authority),
        await client.ix.resolveMarket({ signer: authority, market: m.address, side: outcome.side }),
      ]);
      out.push({ ...base, outcome, memo, signature });
    } catch (e) {
      out.push({ ...base, outcome: { kind: "pending", reason: "error" }, error: String((e as Error).message ?? e).slice(0, 300) });
    }
  }
  return out;
}

export interface SweepResult {
  sigs: string[];
  deposited: number;
  returned: number;
  memo: string;
}

/**
 * After settlement, pull the pool's remaining collateral back to the authority (the
 * liquidity provider), then write the pool's result on-chain as a memo:
 *   "DelayPool pool WHI 15:27>VIC: in 50.00 out 52.31 net +2.31"
 * The pool page reads these memos, so the return figure is measured, not modelled.
 */
export async function sweepPool(client: PmAmmClient, m: TrainMarket): Promise<SweepResult> {
  const authority = client.walletPubkey();
  const conn = client.connection;
  const usdcAta = getAssociatedTokenAddressSync(m.account.collateralMint, authority);
  const bal = async () => Number((await conn.getTokenAccountBalance(usdcAta, "confirmed")).value.amount) / 1e6;
  const lp = await client.fetchLpPosition(m.address, authority);
  const deposited = lp ? lp.collateralDeposited.toNumber() / 1e6 : 0;
  const before = await bal();
  const sigs: string[] = [];
  sigs.push(await client.send.claimLpResiduals(m.address));
  sigs.push(await client.send.claimWinnings(m.address));
  const returned = (await bal()) - before;
  const net = returned - deposited;
  const memo = `DelayPool pool ${m.spec.from} ${m.spec.std}>${m.spec.to} r${m.spec.rid}: in ${deposited.toFixed(2)} out ${returned.toFixed(2)} net ${net >= 0 ? "+" : ""}${net.toFixed(2)}`;
  sigs.push(await client.sendIxs([memoIx(memo, authority), memoIx(`market ${m.address.toBase58()}`)]));
  return { sigs, deposited, returned, memo };
}

/** Pool results written by `sweepPool`, read back from the authority's recent transactions. */
export async function poolResults(client: PmAmmClient, authority = client.walletPubkey(), limit = 1000): Promise<PoolResult[]> {
  const sigs = await client.connection.getSignaturesForAddress(authority, { limit });
  const out: PoolResult[] = [];
  for (const s of sigs) {
    const r = s.memo && !s.err ? parsePoolMemo(s.memo) : null;
    if (r) out.push({ ...r, signature: s.signature, at: s.blockTime ?? null });
  }
  return out;
}
