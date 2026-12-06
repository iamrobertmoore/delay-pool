import "server-only";
import {
  ComputeBudgetProgram,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { PROTOCOL_DAO } from "@pm-amm/sdk";
import type { TrainMarket } from "@delay-pool/rail-resolver";
import { USDC, chain } from "./chain";

const ata = (mint: PublicKey, owner: PublicKey, offCurve = false) => getAssociatedTokenAddressSync(mint, owner, offCurve);

/** Token accounts the user needs, created and paid for by our fee payer so users never need SOL. */
function ataIxs(owner: PublicKey, mints: PublicKey[], payer: PublicKey): TransactionInstruction[] {
  return mints.map((mint) => createAssociatedTokenAccountIdempotentInstruction(payer, ata(mint, owner), owner, mint));
}

async function compile(ixs: TransactionInstruction[]): Promise<VersionedTransaction> {
  const { conn, key } = chain();
  const { blockhash } = await conn.getLatestBlockhash("confirmed");
  const msg = new TransactionMessage({ payerKey: key.publicKey, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message();
  return new VersionedTransaction(msg);
}

function readTokenAmount(base64: string): bigint {
  const buf = Buffer.from(base64, "base64");
  return buf.readBigUInt64LE(64);
}

export interface BuyQuote {
  tx: string;
  amountIn: number;
  yesOut: number;
  payout: number;
}

/**
 * Build a cover purchase: the user spends `amountUsdc` on YES tokens, each of which
 * pays 1 USDC if the train is late. Our key pays fees and token-account rent and
 * signs first; the user's wallet adds the only other signature.
 */
export async function buildBuy(market: TrainMarket, user: PublicKey, amountUsdc: number, opts: { topUpUsdc?: number } = {}): Promise<BuyQuote> {
  const { conn, key, client } = chain();
  const amountIn = Math.round(amountUsdc * 1e6);
  const m = market.account;
  // A wallet arriving from a Blink has no play money: the same transaction gives it some first.
  const topUp = opts.topUpUsdc
    ? [createTransferCheckedInstruction(ata(USDC, key.publicKey), USDC, ata(m.collateralMint, user), key.publicKey, Math.round(opts.topUpUsdc * 1e6), 6)]
    : [];
  const pre = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
    ...ataIxs(user, [m.yesMint, m.noMint, m.collateralMint], key.publicKey),
    ...topUp,
    createAssociatedTokenAccountIdempotentInstruction(key.publicKey, ata(m.collateralMint, PROTOCOL_DAO, true), PROTOCOL_DAO, m.collateralMint),
  ];
  const swap = (minOutput: number) =>
    client.ix.swap({ signer: user, market: market.address, direction: "usdcToYes", amountIn, minOutput, creatorAuthority: m.authority, collateralMint: m.collateralMint });

  // Quote by simulation: the exact YES the program would mint right now.
  const sim = await compile([...pre, await swap(0)]);
  const userYes = ata(m.yesMint, user);
  const res = await conn.simulateTransaction(sim, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    accounts: { encoding: "base64", addresses: [userYes.toBase58()] },
  });
  if (res.value.err) throw new Error(`quote failed: ${JSON.stringify(res.value.err)} ${(res.value.logs ?? []).slice(-3).join(" | ")}`);
  const acct = res.value.accounts?.[0];
  const yesRaw = acct?.data ? readTokenAmount((acct.data as [string, string])[0]) : 0n;
  const before = await conn.getTokenAccountBalance(userYes).then((b) => BigInt(b.value.amount)).catch(() => 0n);
  const got = Number(yesRaw - before);
  if (got <= 0) throw new Error("quote returned no cover");

  const tx = await compile([...pre, await swap(Math.floor(got * 0.97))]);
  tx.sign([key]);
  return { tx: Buffer.from(tx.serialize()).toString("base64"), amountIn: amountIn / 1e6, yesOut: got / 1e6, payout: got / 1e6 };
}

/** Collect a settled market: burns the winning tokens for USDC. The holder must sign. */
export async function buildClaim(market: TrainMarket, user: PublicKey): Promise<string> {
  const { key, client } = chain();
  const m = market.account;
  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
    ...ataIxs(user, [m.yesMint, m.noMint, m.collateralMint], key.publicKey),
    await client.ix.claimWinnings({ signer: user, market: market.address, collateralMint: m.collateralMint }),
  ];
  const tx = await compile(ixs);
  tx.sign([key]);
  return Buffer.from(tx.serialize()).toString("base64");
}

/** One-off play money for a new wallet, from the pool operator's devnet treasury. */
export async function sendStarter(user: PublicKey, amountUsdc: number): Promise<string> {
  const { conn, key } = chain();
  const ixs = [
    createAssociatedTokenAccountIdempotentInstruction(key.publicKey, ata(USDC, user), user, USDC),
    createTransferCheckedInstruction(ata(USDC, key.publicKey), USDC, ata(USDC, user), key.publicKey, Math.round(amountUsdc * 1e6), 6),
  ];
  const tx = await compile(ixs);
  tx.sign([key]);
  const sig = await conn.sendTransaction(tx);
  await conn.confirmTransaction(sig, "confirmed");
  return sig;
}

/**
 * Submit a transaction we built and co-signed, now signed by the user. We only relay
 * transactions whose fee payer is our key and whose signatures are all present.
 */
export async function relay(base64: string): Promise<string> {
  const { conn, key } = chain();
  const tx = VersionedTransaction.deserialize(Buffer.from(base64, "base64"));
  const payer = tx.message.staticAccountKeys[0];
  if (!payer?.equals(key.publicKey)) throw new Error("not a Delay Pool transaction");
  if (tx.signatures.some((s) => s.every((b) => b === 0))) throw new Error("missing signature");
  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3 });
  const conf = await conn.confirmTransaction(sig, "confirmed");
  if (conf.value.err) throw new Error(`transaction failed: ${JSON.stringify(conf.value.err)}`);
  return sig;
}
