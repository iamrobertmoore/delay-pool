import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { USDC, chain } from "@/lib/server/chain";
import { sendStarter } from "@/lib/server/tx";
import { handle, json, limit, pubkey } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const STARTER_USDC = 10;
const funded = new Set<string>();

export const POST = handle(async (req: Request) => {
  const body = (await req.json()) as { wallet?: string };
  const user = pubkey(body.wallet);
  limit("starter:global", 60, 3_600_000);
  limit(`starter:${req.headers.get("x-forwarded-for") ?? "local"}`, 5, 3_600_000);
  const key = user.toBase58();
  const bal = await chain()
    .conn.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC, user))
    .then((b) => b.value.uiAmount ?? 0)
    .catch(() => 0);
  if (funded.has(key) || bal >= 1) return json({ funded: false, usdc: bal });
  funded.add(key);
  const signature = await sendStarter(user, STARTER_USDC);
  return json({ funded: true, usdc: bal + STARTER_USDC, signature });
});
