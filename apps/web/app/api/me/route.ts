import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { getBoard } from "@/lib/server/board";
import { USDC, chain } from "@/lib/server/chain";
import { handle, json, pubkey } from "@/lib/server/http";
import type { Me, Position } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const wallet = pubkey(new URL(req.url).searchParams.get("wallet"));
  const { conn } = chain();
  const [{ markets }, accts] = await Promise.all([
    getBoard(),
    conn.getParsedTokenAccountsByOwner(wallet, { programId: TOKEN_PROGRAM_ID }),
  ]);
  const bal = new Map<string, number>();
  for (const a of accts.value) {
    const info = (a.account.data as { parsed: { info: { mint: string; tokenAmount: { uiAmount: number } } } }).parsed.info;
    bal.set(info.mint, (bal.get(info.mint) ?? 0) + (info.tokenAmount.uiAmount ?? 0));
  }
  const positions: Position[] = [];
  for (const m of markets) {
    const yes = bal.get(m.account.yesMint.toBase58()) ?? 0;
    const no = bal.get(m.account.noMint.toBase58()) ?? 0;
    if (yes <= 0 && no <= 0) continue;
    const ws = m.account.winningSide;
    positions.push({ market: m.address.toBase58(), yes, no, claimable: m.account.resolved && ((ws === 1 && yes > 0) || (ws === 2 && no > 0)) });
  }
  void getAssociatedTokenAddressSync;
  const me: Me = { wallet: wallet.toBase58(), usdc: bal.get(USDC.toBase58()) ?? 0, positions };
  return json(me);
});
