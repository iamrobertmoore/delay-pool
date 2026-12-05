import { getBoard } from "@/lib/server/board";
import { buildClaim } from "@/lib/server/tx";
import { HttpError, handle, json, limit, pubkey } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const POST = handle(async (req: Request) => {
  const body = (await req.json()) as { wallet?: string; market?: string };
  const user = pubkey(body.wallet);
  limit(`claim:${user.toBase58()}`, 20, 60_000);
  const { markets } = await getBoard();
  const m = markets.find((x) => x.address.toBase58() === body.market);
  if (!m) throw new HttpError(404, "no such train market");
  if (!m.account.resolved) throw new HttpError(409, "not settled yet");
  return json({ tx: await buildClaim(m, user) });
});
