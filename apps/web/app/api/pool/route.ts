import { poolResults } from "@delay-pool/rail-resolver";
import { authority, chain } from "@/lib/server/chain";
import { NextResponse } from "next/server";
import { handle } from "@/lib/server/http";
import type { PoolLedger } from "@/lib/types";

export const dynamic = "force-dynamic";

let memo: { at: number; body: PoolLedger } | null = null;

// Same for every visitor: cached at the edge, and the last good ledger kept if the RPC refuses a refresh.
const out = (body: PoolLedger) => NextResponse.json(body, { headers: { "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=300" } });

export const GET = handle(async () => {
  if (memo && Date.now() - memo.at < 60_000) return out(memo.body);
  let results: Awaited<ReturnType<typeof poolResults>>;
  try {
    results = await poolResults(chain().client, authority());
  } catch (e) {
    if (memo) return out(memo.body);
    throw e;
  }
  // One row per train. On 7 December two job runs opened the 18:25 from St Pancras twice;
  // its two pools are shown together.
  const byTrain = new Map<string, (typeof results)[number]>();
  for (const r of results) {
    const k = `${r.from}>${r.to} ${r.rid}`;
    const had = byTrain.get(k);
    byTrain.set(k, had ? { ...had, deposited: had.deposited + r.deposited, returned: had.returned + r.returned, net: had.net + r.net } : r);
  }
  results = [...byTrain.values()];
  const deposited = results.reduce((s, r) => s + r.deposited, 0);
  const net = results.reduce((s, r) => s + r.net, 0);
  const body: PoolLedger = {
    operator: authority().toBase58(),
    pools: results.length,
    deposited,
    net,
    returnPct: deposited > 0 ? (net / deposited) * 100 : 0,
    results: results.slice(0, 60),
  };
  memo = { at: Date.now(), body };
  return out(body);
});
