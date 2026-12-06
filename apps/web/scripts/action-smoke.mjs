// Smoke test for the cover Action, acting as a wallet would: a brand-new keypair asks for
// a $1 cover transaction, signs it and sends it. Devnet play money only.
//   node scripts/action-smoke.mjs https://delay-pool.vercel.app
import { Connection, Keypair, VersionedTransaction } from "@solana/web3.js";

const site = process.argv[2] ?? "https://delay-pool.vercel.app";
const wallet = Keypair.generate();
const meta = await (await fetch(`${site}/api/actions/cover`)).json();
if (meta.disabled) throw new Error(`action disabled: ${meta.description}`);
const href = meta.links.actions[0].href;
const res = await fetch(new URL(href, site), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: wallet.publicKey.toBase58() }) });
const body = await res.json();
if (!res.ok) throw new Error(`POST ${res.status}: ${body.message}`);
const tx = VersionedTransaction.deserialize(Buffer.from(body.transaction, "base64"));
tx.sign([wallet]);
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const sig = await conn.sendRawTransaction(tx.serialize());
const conf = await conn.confirmTransaction(sig, "confirmed");
if (conf.value.err) throw new Error(`failed: ${JSON.stringify(conf.value.err)}`);
console.log(JSON.stringify({ title: meta.title, message: body.message, wallet: wallet.publicKey.toBase58(), signature: sig }, null, 1));
