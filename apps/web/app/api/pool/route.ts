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
  let results;
  try {
    results = await poolResults(chain().client, authority());
  } catch (e) {
    if (memo) return out(memo.body);
    throw e;
  }
  const deposited = results.reduce((s, r) => s + r.deposited, 0);
  const net = results.reduce((s, r) => s + r.net, 0);
  const body: PoolLedger = {
    operator: authority().toBase58(),
    pools: results.length,
    deposited,
    net,
    returnPct: deposited > 0 ? (net / deposited) * 100 : 0,
    results: results.slice(0, 40),
  };
  memo = { at: Date.now(), body };
  return out(body);
});
