// Run one pass of the Delay Pool job from the command line.
//
//   RESOLVER_KEYPAIR_PATH=./resolver.json pnpm tick [--dry-run] [--no-open]
//
// Env: RESOLVER_KEYPAIR (JSON array) or RESOLVER_KEYPAIR_PATH, RPC_URL, RAIL_BASE_URL,
//      RAIL_API_KEY, THRESHOLD_MIN (5), LIQUIDITY (50), MAX_NEW (3), MAX_PER_DAY (10),
//      ALL_TRAINS=1 to ignore the commuter-hours filter.

import { readFileSync } from "node:fs";
import { Connection, Keypair } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { DEVNET_MOCK_USDC, PM_AMM_PROGRAM_ID, huxleySource, runTick } from "../src/index.js";

const env = (k: string, d?: string) => process.env[k] ?? d;

function loadKey(): Keypair {
  const path = env("RESOLVER_KEYPAIR_PATH");
  const raw = env("RESOLVER_KEYPAIR") ?? (path ? readFileSync(path, "utf8") : undefined);
  if (!raw) throw new Error("set RESOLVER_KEYPAIR or RESOLVER_KEYPAIR_PATH");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
}

async function main() {
  const key = loadKey();
  const conn = new Connection(env("RPC_URL", "https://api.devnet.solana.com")!, "confirmed");
  const client = PmAmmClient.fromProvider(new AnchorProvider(conn, new Wallet(key), { commitment: "confirmed" }), PM_AMM_PROGRAM_ID, DEVNET_MOCK_USDC);
  const rail = huxleySource({ baseUrl: env("RAIL_BASE_URL", "https://national-rail-api.davwheat.dev")!, apiKey: env("RAIL_API_KEY") });
  const before = await conn.getBalance(key.publicKey);
  const report = await runTick(client, rail, {
    thresholdMin: Number(env("THRESHOLD_MIN", "5")),
    liquidity: Number(env("LIQUIDITY", "50")),
    maxNew: Number(env("MAX_NEW", "3")),
    maxPerDay: Number(env("MAX_PER_DAY", "10")),
    allTrains: env("ALL_TRAINS") === "1",
    dryRun: process.argv.includes("--dry-run"),
    open: !process.argv.includes("--no-open"),
  });
  const after = await conn.getBalance(key.publicKey);
  console.log(JSON.stringify({ ...report, solSpent: (before - after) / 1e9, solLeft: after / 1e9 }, null, 2));
}

main().catch((e) => {
  console.error(String(e?.stack ?? e).slice(0, 1000));
  process.exit(1);
});
