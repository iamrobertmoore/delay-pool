import { getBoard, getBoardFresh } from "@/lib/server/board";
import { buildBuy } from "@/lib/server/tx";
import { HttpError, handle, json, limit, pubkey } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const POST = handle(async (req: Request) => {
  const body = (await req.json()) as { wallet?: string; market?: string; amount?: number };
  const user = pubkey(body.wallet);
  limit(`buy:${user.toBase58()}`, 20, 60_000);
  const amount = Number(body.amount);
  if (!(amount >= 0.1 && amount <= 20)) throw new HttpError(400, "cover amount must be between $0.10 and $20");
  let { board, markets } = await getBoard();
  let m = markets.find((x) => x.address.toBase58() === body.market);
  // A train opened on request a moment ago may not be in this instance's cached board yet.
  if (!m && typeof body.market === "string" && body.market.length >= 32) {
    ({ board, markets } = await getBoardFresh());
    m = markets.find((x) => x.address.toBase58() === body.market);
  }
  if (!m) throw new HttpError(404, "no such train market");
  if (m.account.resolved || m.account.endTs.toNumber() <= Math.floor(Date.now() / 1000) + 15) throw new HttpError(409, "this train has left: cover is closed");
  const row = board.rows.find((r) => r.market === body.market);
  if (row?.suspended) throw new HttpError(409, "this train is already forecast late: cover is closed");
  return json(await buildBuy(m, user, amount));
});
