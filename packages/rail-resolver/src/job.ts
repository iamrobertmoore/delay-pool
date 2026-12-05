// One pass of the Delay Pool job: settle trains that have arrived, return the pool's
// collateral to the operator, then open markets for the next commuter trains.
// Idempotent: safe to run as often as you like.

import type { PmAmmClient } from "@pm-amm/sdk";
import type { RailSource } from "./darwin.js";
import { listTrainMarkets, openMarkets, poolResults, settleDue, sweepPool, type OpenedMarket, type Settlement } from "./pmamm.js";
import { WHITSTABLE_ROUTES, commuterTrains, seedPriceBps } from "./policy.js";
import { runDate } from "./market-name.js";

export interface TickOptions {
  thresholdMin?: number;
  liquidity?: number;
  maxNew?: number;
  maxPerDay?: number;
  allTrains?: boolean;
  dryRun?: boolean;
  open?: boolean;
}

export interface TickReport {
  authority: string;
  settled: Settlement[];
  swept: { market: string; sigs?: string[]; memo?: string; error?: string }[];
  opened: OpenedMarket[];
}

export async function runTick(client: PmAmmClient, rail: RailSource, o: TickOptions = {}): Promise<TickReport> {
  const authority = client.walletPubkey();
  let markets = await listTrainMarkets(client, authority);
  const settled = await settleDue(client, rail, markets, { dryRun: o.dryRun });

  // Sweep every settled pool from the last two days that has no result memo yet,
  // so a failed sweep is retried on the next pass.
  const swept: TickReport["swept"] = [];
  if (!o.dryRun) {
    markets = await listTrainMarkets(client, authority);
    const done = new Set((await poolResults(client)).map((r) => r.rid));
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
  if (o.open !== false) {
    markets = await listTrainMarkets(client, authority);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
    const openedToday = markets.filter((m) => runDate(m.spec.rid) === today).length;
    const room = Math.max(0, (o.maxPerDay ?? 10) - openedToday);
    opened = await openMarkets(client, rail, markets, {
      routes: WHITSTABLE_ROUTES,
      thresholdMin: o.thresholdMin ?? 5,
      liquidity: o.liquidity ?? 50,
      seedBps: seedPriceBps,
      include: o.allTrains ? undefined : commuterTrains,
      maxNew: Math.min(o.maxNew ?? 3, room),
      dryRun: o.dryRun,
    });
  }
  return { authority: authority.toBase58(), settled, swept, opened };
}
