import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { USDC, chain } from "@/lib/server/chain";
import { sendStarter } from "@/lib/server/tx";
import { HttpError, handle, json, limit, pubkey } from "@/lib/server/http";
import { clientIp } from "@/lib/server/anytrain";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const STARTER_USDC = 10;
/** Wallets being topped up on this instance right now, so a double tap sends once. */
const sending = new Set<string>();

/**
 * $10 of devnet play money for a wallet holding less than $1. Every page load asks, so the
 * check is free and only an actual send counts against the limits. A failed send can be
 * retried straight away.
 */
export const POST = handle(async (req: Request) => {
  const body = (await req.json()) as { wallet?: string };
  const user = pubkey(body.wallet);
  const key = user.toBase58();
  const bal = await chain()
    .conn.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC, user))
    .then((b) => b.value.uiAmount ?? 0)
    .catch(() => 0);
  if (bal >= 1) return json({ funded: false, usdc: bal });
  if (sending.has(key)) return json({ funded: true, pending: true, usdc: bal });
  limit("starter:global", 400, 3_600_000);
  limit(`starter:ip:${clientIp(req)}`, 12, 3_600_000);
  limit(`starter:wallet:${key}`, 4, 3_600_000);
  sending.add(key);
  try {
    const signature = await sendStarter(user, STARTER_USDC);
    return json({ funded: true, usdc: bal + STARTER_USDC, signature });
  } catch (e) {
    throw new HttpError(503, `The network did not take the top-up (${(e as Error).message.slice(0, 80)}). Try again.`);
  } finally {
    sending.delete(key);
  }
});
