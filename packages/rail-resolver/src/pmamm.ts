// The pm-AMM side of the resolver: find our train markets on-chain, open new ones
// from the live departure board, and settle finished ones with the evidence written
// beside the settlement as a memo. Any pm-AMM market named with `encodeMarketName`
// can be settled this way by whoever holds its authority key.

import { ComputeBudgetProgram, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { PmAmmClient, randomU48, type MarketAccount } from "@pm-amm/sdk";
import { decide, evidence, type Outcome } from "./outcome.js";
import { encodeMarketName, parseMarketName, type TrainMarketSpec } from "./market-name.js";
import type { RailSource } from "./darwin.js";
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

  for (const route of o.routes) {
    // Two board reads cover the next four hours (the board looks at most 4 h ahead).
    const seen = new Map<string, Awaited<ReturnType<RailSource["departures"]>>[number]>();
    for (const [off, win] of [[0, 120], [119, 120]] as const) {
      for (const s of await rail.departures(route.from, route.to, off, win)) seen.set(s.rid, s);
    }
    for (const svc of [...seen.values()].sort((a, b) => a.std.localeCompare(b.std))) {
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

/** After settlement, pull the pool's remaining collateral back to the authority (the LP). */
export async function sweepPool(client: PmAmmClient, market: PublicKey): Promise<string[]> {
  const sigs: string[] = [];
  sigs.push(await client.send.claimLpResiduals(market));
  sigs.push(await client.send.claimWinnings(market));
  return sigs;
}
