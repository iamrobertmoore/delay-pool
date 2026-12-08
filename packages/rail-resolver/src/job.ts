// One pass of the Delay Pool job: settle trains that have arrived, return the pool's
// collateral to the operator, then open markets for the next commuter trains.
// Idempotent: safe to run as often as you like.

import type { PmAmmClient } from "@pm-amm/sdk";
import type { RailSource } from "./darwin.js";
import { openMarkets, recentTrainMarkets, settleDue, sweepPool, type OpenedMarket, type Settlement } from "./pmamm.js";
import { WHITSTABLE_ROUTES, commuterTrains, isWhitstableRoute, lateRecords, seedPriceBps } from "./policy.js";
import { runDate } from "./market-name.js";

export interface TickOptions {
  thresholdMin?: number;
  liquidity?: number;
  maxNew?: number;
  maxPerDay?: number;
  perHour?: number;
  allTrains?: boolean;
  dryRun?: boolean;
  open?: boolean;
  /** Keep this much SOL for settling, sweeping and the fee relay: below it, no new markets open. */
  reserveSol?: number;
  /** Devnet only: when the operator's play money drops below `refillBelow`, ask this faucet for more. */
  faucetUrl?: string;
  refillBelow?: number;
}

export interface TickReport {
  authority: string;
  settled: Settlement[];
  swept: { market: string; sigs?: string[]; memo?: string; error?: string }[];
  opened: OpenedMarket[];
  /** Operator SOL at the start of the opening step, and whether opening was held back to keep the reserve. */
  sol?: number;
  heldForReserve?: boolean;
  usdc?: number;
  refilled?: string;
}

export async function runTick(client: PmAmmClient, rail: RailSource, o: TickOptions = {}): Promise<TickReport> {
  const authority = client.walletPubkey();
  // Markets from the last three days are all the job ever acts on.
  const since = Math.floor(Date.now() / 1000) - 3 * 86_400;
  let { markets } = await recentTrainMarkets(client, authority, since);
  const settled = await settleDue(client, rail, markets, { dryRun: o.dryRun });

  // Sweep every settled pool from the last two days that has no result memo yet,
  // so a failed sweep is retried on the next pass.
  const swept: TickReport["swept"] = [];
  if (!o.dryRun) {
    const fresh = await recentTrainMarkets(client, authority, since);
    markets = fresh.markets;
    const done = new Set((fresh.log?.pools ?? []).map((r) => r.rid));
    const recent = new Set([0, 1].map((d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(Date.now() - d * 86_400_000))));
    for (const m of markets) {
      if (!m.account.resolved || done.has(m.spec.rid) || !recent.has(runDate(m.spec.rid))) continue;
      try {
        const r = await sweepPool(client, m);
        swept.push({ market: m.address.toBase58(), sigs: r.sigs, memo: r.memo });
      } catch (e) {
        swept.push({ market: m.address.toBase58(), error: String((e as Error).message).slice(0, 200) });
      }
    }
  }

  let opened: OpenedMarket[] = [];
  // Opening a market locks about 0.028 SOL of rent; settling costs a few thousand lamports.
  // Hold back opening near the floor so arrived trains still settle and pay out.
  const sol = (await client.connection.getBalance(authority, "confirmed")) / 1e9;
  const heldForReserve = sol < (o.reserveSol ?? 0.06);
  // Devnet play money runs down as pools are seeded and new wallets are given a stake.
  let usdc: number | undefined;
  let refilled: string | undefined;
  try {
    const owner = authority;
    const accts = await client.connection.getParsedTokenAccountsByOwner(owner, { mint: client.collateralMint });
    usdc = accts.value.reduce((n, a) => n + Number(a.account.data.parsed?.info?.tokenAmount?.uiAmount ?? 0), 0);
    if (o.faucetUrl && !o.dryRun && usdc < (o.refillBelow ?? 300)) {
      const r = await fetch(o.faucetUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: owner.toBase58() }) });
      refilled = r.ok ? String(((await r.json()) as { signature?: string }).signature ?? "ok") : `faucet ${r.status}`;
    }
  } catch (e) {
    refilled = `refill failed: ${String((e as Error).message).slice(0, 120)}`;
  }
  if (o.open !== false && !heldForReserve) {
    const now = await recentTrainMarkets(client, authority, 0);
    markets = now.markets;
    // Price each new train from how often trains in its direction have actually run late.
    const records = lateRecords(now.log?.settlements.values() ?? []);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
    // Trains opened on request have their own daily cap; this one is the job's.
    const openedToday = markets.filter((m) => runDate(m.spec.rid) === today && isWhitstableRoute(m.spec)).length;
    const room = Math.max(0, (o.maxPerDay ?? 20) - openedToday);
    opened = await openMarkets(client, rail, markets, {
      routes: WHITSTABLE_ROUTES,
      thresholdMin: o.thresholdMin ?? 5,
      liquidity: o.liquidity ?? 50,
      seedBps: (route) => seedPriceBps(route.from === "WHI" ? records.up : records.down),
      include: o.allTrains ? undefined : commuterTrains,
      maxNew: Math.min(o.maxNew ?? 3, room),
      perHour: o.perHour ?? 1,
      dryRun: o.dryRun,
    });
  }
  return { authority: authority.toBase58(), settled, swept, opened, sol, heldForReserve, usdc, refilled };
}
