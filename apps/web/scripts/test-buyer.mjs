// A test wallet that uses the live site the way a commuter would: $1 of cover on every train
// open for cover, bought through the public Solana Action, and every payout collected.
// Devnet play money only. The keypair file is created on first run and kept.
//   node scripts/test-buyer.mjs <keypair.json> [https://delay-pool.vercel.app]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Keypair, VersionedTransaction } from "@solana/web3.js";

const [keyPath, site = "https://delay-pool.vercel.app"] = process.argv.slice(2);
if (!keyPath) throw new Error("usage: test-buyer.mjs <keypair.json> [site]");
if (!existsSync(keyPath)) writeFileSync(keyPath, JSON.stringify([...Keypair.generate().secretKey]), { mode: 0o600 });
const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath, "utf8"))));
const me = wallet.publicKey.toBase58();

const get = async (path) => {
  const res = await fetch(new URL(path, site));
  const body = await res.json();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${body.error ?? body.message ?? ""}`);
  return body;
};
const post = async (path, payload) => {
  const res = await fetch(new URL(path, site), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const body = await res.json();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${body.error ?? body.message ?? ""}`);
  return body;
};
/** Sign a transaction the server built (and fee-paid), and relay it through the site. */
const signAndSend = async (b64) => {
  const tx = VersionedTransaction.deserialize(Buffer.from(b64, "base64"));
  tx.sign([wallet]);
  return (await post("/api/send", { tx: Buffer.from(tx.serialize()).toString("base64") })).signature;
};

const [board, mine] = await Promise.all([get("/api/board"), get(`/api/me?wallet=${me}`)]);
const held = new Set(mine.positions.map((p) => p.market));
const out = { wallet: me, usdc: mine.usdc, bought: [], collected: [], errors: [] };

for (const r of board.rows) {
  if (r.state !== "open" || r.suspended || held.has(r.market)) continue;
  try {
    const { transaction } = await post(`/api/actions/cover?market=${r.market}&amount=1`, { account: me });
    out.bought.push({ train: `${r.date} ${r.std} ${r.from}>${r.to}`, signature: await signAndSend(transaction) });
  } catch (e) {
    out.errors.push(`buy ${r.std} ${r.from}: ${e.message}`);
  }
}
for (const p of mine.positions) {
  if (!p.claimable) continue;
  try {
    const { tx } = await post("/api/claim", { wallet: me, market: p.market });
    out.collected.push({ market: p.market, amount: p.yes, signature: await signAndSend(tx) });
  } catch (e) {
    out.errors.push(`collect ${p.market}: ${e.message}`);
  }
}
console.log(JSON.stringify(out));
