"use client";
import { Keypair, PublicKey, VersionedTransaction } from "@solana/web3.js";

export interface AppWallet {
  kind: "burner" | "solflare";
  publicKey: PublicKey;
  sign(tx: VersionedTransaction): Promise<VersionedTransaction>;
  disconnect?(): Promise<void>;
}

const BURNER_KEY = "delaypool.burner.v1";

/** A play-money wallet kept in this browser. Devnet only: never hold real funds in it. */
export function burnerWallet(): AppWallet {
  let kp: Keypair;
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(BURNER_KEY) : null;
  if (saved) kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved)));
  else {
    kp = Keypair.generate();
    localStorage.setItem(BURNER_KEY, JSON.stringify(Array.from(kp.secretKey)));
  }
  return {
    kind: "burner",
    publicKey: kp.publicKey,
    async sign(tx) {
      tx.sign([kp]);
      return tx;
    },
  };
}

export async function solflareWallet(): Promise<AppWallet> {
  const { SolflareWalletAdapter } = await import("@solana/wallet-adapter-solflare");
  const { WalletAdapterNetwork } = await import("@solana/wallet-adapter-base");
  const adapter = new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet });
  await adapter.connect();
  if (!adapter.publicKey) throw new Error("Solflare did not connect");
  return {
    kind: "solflare",
    publicKey: adapter.publicKey,
    sign: (tx) => adapter.signTransaction(tx),
    disconnect: () => adapter.disconnect(),
  };
}

/** Sign a transaction the server built and co-signed, then hand it back to be relayed. */
export async function signAndSend(wallet: AppWallet, base64: string): Promise<string> {
  const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  const signed = await wallet.sign(tx);
  const bytes = signed.serialize();
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const res = await fetch("/api/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tx: btoa(bin) }) });
  const body = (await res.json()) as { signature?: string; error?: string };
  if (!res.ok || !body.signature) throw new Error(body.error ?? "could not send");
  return body.signature;
}

const PAID_KEY = "delaypool.paid.v1";
export interface PaidRecord { amount: number; signature: string; at: number }
export function paidRecords(): Record<string, PaidRecord> {
  try { return JSON.parse(localStorage.getItem(PAID_KEY) ?? "{}"); } catch { return {}; }
}
export function savePaid(market: string, rec: PaidRecord) {
  const all = paidRecords();
  all[market] = rec;
  localStorage.setItem(PAID_KEY, JSON.stringify(all));
}
