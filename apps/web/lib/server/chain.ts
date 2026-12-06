import "server-only";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { DEVNET_MOCK_USDC, PM_AMM_PROGRAM_ID, failoverFetch, huxleySource, rpcEndpoints, type RailSource } from "@delay-pool/rail-resolver";

let cached: { conn: Connection; key: Keypair; client: PmAmmClient; rail: RailSource } | null = null;

function loadKey(): Keypair {
  const raw = process.env.RESOLVER_KEYPAIR;
  if (!raw) throw new Error("RESOLVER_KEYPAIR is not set");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
}

/** The resolver key is the market authority, the pool's liquidity provider and the fee payer for users. */
export function chain() {
  if (cached) return cached;
  // RPC_URL may list several endpoints, comma-separated; requests fail over between them.
  const endpoints = rpcEndpoints(process.env.RPC_URL);
  const conn = new Connection(endpoints[0]!, {
    commitment: "confirmed",
    fetch: failoverFetch(endpoints) as unknown as typeof fetch,
    disableRetryOnRateLimit: true,
  });
  const key = loadKey();
  const client = PmAmmClient.fromProvider(new AnchorProvider(conn, new Wallet(key), { commitment: "confirmed" }), PM_AMM_PROGRAM_ID, DEVNET_MOCK_USDC);
  const rail = huxleySource({
    baseUrl: process.env.RAIL_BASE_URL ?? "https://national-rail-api.davwheat.dev",
    apiKey: process.env.RAIL_API_KEY || undefined,
  });
  cached = { conn, key, client, rail };
  return cached;
}

export function authority(): PublicKey {
  return chain().key.publicKey;
}

export const USDC = DEVNET_MOCK_USDC;
