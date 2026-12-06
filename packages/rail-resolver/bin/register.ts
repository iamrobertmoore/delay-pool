// Write a register memo for every train market the authority created that is not yet
// in the register. Uses a program scan, so run it from a machine the RPC does not throttle.
//
//   RESOLVER_KEYPAIR_PATH=./resolver.json pnpm register [--dry-run]

import { readFileSync } from "node:fs";
import { ComputeBudgetProgram, Connection, Keypair } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { DEVNET_MOCK_USDC, PM_AMM_PROGRAM_ID, listTrainMarkets, memoIx, registerMemo, scanAuthority } from "../src/index.js";

async function main() {
  const path = process.env.RESOLVER_KEYPAIR_PATH;
  const raw = process.env.RESOLVER_KEYPAIR ?? (path ? readFileSync(path, "utf8") : undefined);
  if (!raw) throw new Error("set RESOLVER_KEYPAIR or RESOLVER_KEYPAIR_PATH");
  const key = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  const conn = new Connection(process.env.RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.fromProvider(new AnchorProvider(conn, new Wallet(key), { commitment: "confirmed" }), PM_AMM_PROGRAM_ID, DEVNET_MOCK_USDC);
  const all = await listTrainMarkets(client, key.publicKey);
  const known = new Set((await scanAuthority(conn, key.publicKey, 0, 10)).markets);
  const missing = all.filter((m) => !known.has(m.address.toBase58()));
  console.log(`${all.length} markets, ${missing.length} not registered`);
  if (process.argv.includes("--dry-run")) return;
  // A memo costs about 50k compute units; four fit in one transaction.
  for (let i = 0; i < missing.length; i += 4) {
    const batch = missing.slice(i, i + 4);
    const sig = await client.sendIxs([
      ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
      ...batch.map((m) => memoIx(registerMemo(m.address, m.spec), key.publicKey)),
    ]);
    console.log(sig, batch.map((m) => m.name).join(" | "));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
