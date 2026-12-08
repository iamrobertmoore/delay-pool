// The pm-AMM side of the resolver: find our train markets on-chain, open new ones
// from the live departure board, and settle finished ones with the evidence written
// beside the settlement as a memo. Any pm-AMM market named with `encodeMarketName`
// can be settled this way by whoever holds its authority key.

import { createHash } from "node:crypto";
import { ComputeBudgetProgram, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PmAmmClient, type MarketAccount } from "@pm-amm/sdk";
import { decide, evidence, type Outcome } from "./outcome.js";
import { encodeMarketName, parseMarketName, runDate as runDateOf, type TrainMarketSpec } from "./market-name.js";
import type { RailSource } from "./darwin.js";
import { parsePoolMemo, type PoolResult } from "./memo.js";
import { hhmm, londonToUnix } from "./time.js";
import { isWhitstableRoute } from "./policy.js";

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

// ---------------------------------------------------------------------------
// The market register. Listing markets by program scan (getProgramAccounts) is the
// call public RPCs throttle hardest, so every market is also announced in a memo the
// authority signs ("DelayPool market <address> <name>"). One signature scan of the
// authority then gives the markets, their settlement evidence and pool results.

const B58 = "[1-9A-HJ-NP-Za-km-z]{32,44}";
const MARKET_RE = new RegExp(`\\bmarket (${B58})`, "g");
const SETTLE_RE = /^DelayPool ([A-Z]{3})>([A-Z]{3}) rid (\d{15}):/;

export interface MemoEntry {
  signature: string;
  memo: string;
  at: number | null;
}

export interface AuthorityLog {
  /** Market addresses announced or swept, newest first. */
  markets: string[];
  /** Settlement evidence, keyed by `settlementKey`. */
  settlements: Map<string, MemoEntry>;
  pools: PoolResult[];
}

export const settlementKey = (from: string, to: string, rid: string) => `${from}>${to} ${rid}`;

interface SigLike {
  signature: string;
  memo: string | null;
  err: unknown;
  blockTime?: number | null;
}

/** Split a transaction's memo field ("[n] text; [n] text") into its memos. */
export function splitMemos(field: string): string[] {
  return field.split(/;\s(?=\[\d+\]\s)/).map((m) => m.replace(/^\[\d+\]\s*/, "").trim()).filter(Boolean);
}

/** Read the register, settlement evidence and pool results out of the authority's signatures. */
export function readAuthorityLog(sigs: SigLike[]): AuthorityLog {
  const seen = new Set<string>();
  const markets: string[] = [];
  const settlements = new Map<string, MemoEntry>();
  const pools: PoolResult[] = [];
  for (const s of sigs) {
    if (!s.memo || s.err) continue;
    for (const memo of splitMemos(s.memo)) {
      for (const m of memo.matchAll(MARKET_RE)) {
        if (!seen.has(m[1]!)) (seen.add(m[1]!), markets.push(m[1]!));
      }
      const st = SETTLE_RE.exec(memo);
      if (st) {
        const key = settlementKey(st[1]!, st[2]!, st[3]!);
        if (!settlements.has(key)) settlements.set(key, { signature: s.signature, memo, at: s.blockTime ?? null });
      }
      const pool = parsePoolMemo(memo);
      if (pool) pools.push({ ...pool, signature: s.signature, at: s.blockTime ?? null });
    }
  }
  return { markets, settlements, pools };
}

/** Scan the authority's signatures back to `sinceUnix` (at most `maxPages` of 1000). */
export async function scanAuthority(conn: PmAmmClient["connection"], authority: PublicKey, sinceUnix: number, maxPages = 5): Promise<AuthorityLog> {
  const all: SigLike[] = [];
  let before: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const batch = await conn.getSignaturesForAddress(authority, { limit: 1000, before });
    all.push(...batch);
    const last = batch[batch.length - 1];
    if (batch.length < 1000 || !last || (last.blockTime ?? 0) < sinceUnix) break;
    before = last.signature;
  }
  return readAuthorityLog(all);
}

/**
 * Train markets from the register: one signature scan plus batched account reads.
 * Falls back to a program scan if the register is empty or unreadable.
 */
export async function recentTrainMarkets(
  client: PmAmmClient,
  authority: PublicKey,
  sinceUnix: number,
): Promise<{ markets: TrainMarket[]; log: AuthorityLog | null }> {
  let log: AuthorityLog | null = null;
  try {
    log = await scanAuthority(client.connection, authority, sinceUnix);
  } catch {
    log = null;
  }
  if (!log || log.markets.length === 0) return { markets: await listTrainMarkets(client, authority), log };
  const addrs = log.markets.map((a) => new PublicKey(a));
  const out: TrainMarket[] = [];
  for (let i = 0; i < addrs.length; i += 100) {
    const chunk = addrs.slice(i, i + 100);
    const accts = (await (client.program.account as unknown as { market: { fetchMultiple(a: PublicKey[]): Promise<unknown[]> } }).market.fetchMultiple(chunk)) as (MarketAccount | null)[];
    accts.forEach((account, j) => {
      if (!account || !account.authority.equals(authority)) return;
      const name = decodeName(account.name as unknown as number[]);
      const spec = parseMarketName(name);
      if (spec) out.push({ address: chunk[j]!, spec, account, name });
    });
  }
  return { markets: out.sort((a, b) => a.account.endTs.toNumber() - b.account.endTs.toNumber()), log };
}

/** The register entry for a market. */
export const registerMemo = (market: PublicKey, spec: TrainMarketSpec) => `DelayPool market ${market.toBase58()} ${encodeMarketName(spec)}`;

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
  /** At most this many markets per direction (to London, home) per departure hour, so cover spreads across the day. */
  perHour?: number;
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
 * Market ID for a market the job opens. With an hourly limit it names the n-th market in a
 * direction's departure hour; without one, the train. Two job runs that race for the same
 * slot derive the same market address, so the chain refuses the second.
 */
export function marketIdFor(authority: PublicKey, lockKey: string): number {
  return createHash("sha256").update(`delay-pool|${authority.toBase58()}|${lockKey}`).digest().readUIntBE(0, 6);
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
  const slot = (from: string, date: string, std: string) => `${date} ${std.slice(0, 2)} ${from === "WHI" ? "up" : "down"}`;
  const perSlot = new Map<string, number>();
  for (const m of existing) {
    // Trains opened on request on other routes do not use up the job's hourly slots.
    if (!isWhitstableRoute(m.spec)) continue;
    const k = slot(m.spec.from, runDateOf(m.spec.rid), m.spec.std);
    perSlot.set(k, (perSlot.get(k) ?? 0) + 1);
  }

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
      const sk = slot(route.from, svc.std.slice(0, 10), std);
      if (o.perHour && (perSlot.get(sk) ?? 0) >= o.perHour) continue;
      if (svc.isCancelled) { results.push({ spec, seedBps, closesAt, skipped: "already cancelled" }); continue; }
      if (closesAt - now < minLead) { results.push({ spec, seedBps, closesAt, skipped: "departs too soon" }); continue; }
      if (opened >= o.maxNew) { results.push({ spec, seedBps, closesAt, skipped: "cap reached" }); continue; }
      opened++;
      const nth = perSlot.get(sk) ?? 0;
      perSlot.set(sk, nth + 1);
      if (o.dryRun) { results.push({ spec, seedBps, closesAt, skipped: "dry run" }); continue; }

      const marketId = marketIdFor(authority, o.perHour ? `${sk}|${nth}|${o.thresholdMin}` : key);
      const r = await openOne(client, spec, closesAt, seedBps, o.liquidity, marketId);
      if (r.signature) have.add(key);
      results.push(r);
    }
  }
  return results;
}

/** The market key for one train: the same train always derives the same address. */
export const trainKey = (spec: TrainMarketSpec) => `${spec.rid}|${spec.from}|${spec.to}|${spec.thresholdMin}`;

/**
 * Create one train's market, seed its pool and announce it in the register. When the
 * address is already taken (another run, or another request, opened it a moment ago),
 * reports it as skipped with the existing market's address.
 */
export async function openOne(client: PmAmmClient, spec: TrainMarketSpec, closesAt: number, seedBps: number, liquidity: number, marketId: number): Promise<OpenedMarket> {
  const authority = client.walletPubkey();
  const market = client.marketPda(marketId);
  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
    await client.ix.initializeMarket({ authority, marketId, endTs: closesAt, name: encodeMarketName(spec), initialPriceBps: seedBps }),
    await client.ix.depositLiquidity({ signer: authority, market, amount: Math.round(liquidity * 1e6) }),
  ];
  let signature: string;
  try {
    signature = await client.sendIxs(ixs);
  } catch (e) {
    // Another run opened this slot's market a moment ago: the address is taken.
    if (await client.connection.getAccountInfo(market)) return { spec, market: market.toBase58(), seedBps, closesAt, skipped: "slot opened by another run" };
    throw e;
  }
  // Announce the market in the register; retried once, and reported if it fails.
  let registered = false;
  for (let attempt = 0; attempt < 2 && !registered; attempt++) {
    try {
      await client.sendIxs([memoIx(registerMemo(market, spec), authority)]);
      registered = true;
    } catch {
      /* retry once */
    }
  }
  if (!registered) return { spec, market: market.toBase58(), signature, seedBps, closesAt, skipped: "opened, not registered" };
  return { spec, market: market.toBase58(), signature, seedBps, closesAt };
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
      const svc = await rail.service(m.spec.rid, m.spec);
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
