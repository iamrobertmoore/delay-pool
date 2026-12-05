// One pass of the Delay Pool job: settle trains that have arrived, return the pool's
// collateral to the operator, then open markets for the next commuter trains.
// Idempotent: safe to run as often as you like.

import type { PmAmmClient } from "@pm-amm/sdk";
import type { RailSource } from "./darwin.js";
import { listTrainMarkets, openMarkets, settleDue, sweepPool, type OpenedMarket, type Settlement } from "./pmamm.js";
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
  swept: { market: string; sigs?: string[]; error?: string }[];
  opened: OpenedMarket[];
}

export async function runTick(client: PmAmmClient, rail: RailSource, o: TickOptions = {}): Promise<TickReport> {
  const authority = client.walletPubkey();
  let markets = await listTrainMarkets(client, authority);
  const settled = await settleDue(client, rail, markets, { dryRun: o.dryRun });

  const swept: TickReport["swept"] = [];
  for (const s of settled) {
    if (!s.signature) continue;
    const m = markets.find((x) => x.address.toBase58() === s.market);
    if (!m) continue;
    try {
      swept.push({ market: s.market, sigs: await sweepPool(client, m.address) });
    } catch (e) {
      swept.push({ market: s.market, error: String((e as Error).message).slice(0, 200) });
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
