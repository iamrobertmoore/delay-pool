import { settlementKey, type AuthorityLog, type TrainMarket } from "@delay-pool/rail-resolver";

/**
 * Totals since the first train, from the authority's on-chain memos: every settlement memo and
 * every pool result, one per train. The market register only starts on 6 December, so counting
 * register markets alone would miss the first trains (and their payouts).
 */
export function countsOf(markets: TrainMarket[], log: AuthorityLog | null): { markets: number; settled: number; late: number; paid: number } {
  if (!log) {
    const settled = markets.filter((m) => m.account.resolved);
    const late = settled.filter((m) => m.account.winningSide === 1).length;
    return { markets: markets.length, settled: settled.length, late, paid: 0 };
  }
  const verdicts = new Map<string, boolean>();
  for (const [key, e] of log.settlements) {
    const v = /: (YES|NO)\b/.exec(e.memo)?.[1];
    if (v) verdicts.set(key, v === "YES");
  }
  // A pool pays out only when a late train had cover on it: its result is then below zero.
  const net = new Map<string, number>();
  for (const p of log.pools) {
    const k = settlementKey(p.from, p.to, p.rid);
    net.set(k, (net.get(k) ?? 0) + p.net);
  }
  const paid = [...net].filter(([k, n]) => verdicts.get(k) === true && n <= -0.005).length;
  const pending = markets.filter((m) => !m.account.resolved).length;
  return { markets: verdicts.size + pending, settled: verdicts.size, late: [...verdicts.values()].filter(Boolean).length, paid };
}
