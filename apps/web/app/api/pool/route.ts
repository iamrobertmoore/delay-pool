import { poolResults } from "@delay-pool/rail-resolver";
import { authority, chain } from "@/lib/server/chain";
import { handle, json } from "@/lib/server/http";
import type { PoolLedger } from "@/lib/types";

export const dynamic = "force-dynamic";

let memo: { at: number; body: PoolLedger } | null = null;

export const GET = handle(async () => {
  if (memo && Date.now() - memo.at < 60_000) return json(memo.body);
  const results = await poolResults(chain().client, authority());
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
  return json(body);
});
