import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { getBoard, getBoardFresh } from "@/lib/server/board";
import { USDC, chain } from "@/lib/server/chain";
import { buildBuy } from "@/lib/server/tx";
import { actionError, actionJson, actionOptions } from "@/lib/server/actions";
import { limit } from "@/lib/server/http";
import type { BoardRow } from "@/lib/types";
import { stationName } from "@/lib/stations";

export const dynamic = "force-dynamic";

const AMOUNTS = [1, 2, 5];
const short = (crs: string) => stationName(crs).replace(/^London /, "");
const cents = (p: number) => `${Math.round(p * 100)}¢`;

/** The train this Blink covers: the one asked for, or the next open train to London, else home. */
async function pick(url: URL): Promise<BoardRow | null> {
  const { board } = await getBoard();
  const open = board.rows.filter((r) => r.state === "open");
  const want = url.searchParams.get("market");
  if (want) {
    // A train opened on request a moment ago may not be in this instance's cached board yet.
    const hit = open.find((r) => r.market === want) ?? (board.rows.some((r) => r.market === want) ? null : (await getBoardFresh()).board.rows.find((r) => r.market === want && r.state === "open"));
    return hit ?? null;
  }
  return open.find((r) => r.from === "WHI") ?? open[0] ?? null;
}

export const OPTIONS = actionOptions;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const icon = `${url.origin}/blink.png`;
  try {
    const r = await pick(url);
    if (!r || r.price == null) {
      return actionJson({
        type: "action",
        icon,
        title: "Delay Pool: cover on your train",
        description:
          "No train is open for cover right now. Cover opens up to four hours before departure for commuter trains on the Whitstable line, and any other direct train opens on delay-pool.vercel.app. Solana devnet, play money.",
        label: "No train open",
        disabled: true,
      });
    }
    const base = `/api/actions/cover?market=${r.market}`;
    return actionJson({
      type: "action",
      icon,
      title: `Cover the ${r.std} ${short(r.from)} to ${short(r.to)}`,
      description: `${cents(r.price)} buys $1 of cover. If it arrives ${r.thresholdMin} minutes late or more, or is cancelled, each dollar of cover pays $1 minutes after arrival, settled from National Rail data. Solana devnet, play money: a wallet with none gets its stake as play money in the same transaction.`,
      label: "Cover",
      links: { actions: AMOUNTS.map((a) => ({ type: "transaction", label: `Cover $${a}`, href: `${base}&amount=${a}` })) },
    });
  } catch (e) {
    return actionError(`Board unavailable: ${(e as Error).message}`.slice(0, 200), 503);
  }
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  try {
    const body = (await req.json()) as { account?: string };
    let user: PublicKey;
    try {
      user = new PublicKey(body.account ?? "");
    } catch {
      return actionError("Invalid account");
    }
    limit(`action:${user.toBase58()}`, 10, 60_000);
    const amount = Number(url.searchParams.get("amount"));
    if (!AMOUNTS.includes(amount)) return actionError("Pick $1, $2 or $5 of cover");
    const r = await pick(url);
    if (!r) return actionError("This train is no longer open for cover");
    if (r.suspended) return actionError("This train is already forecast late: cover is closed");
    const { markets } = await getBoard();
    const m = markets.find((x) => x.address.toBase58() === r.market);
    if (!m) return actionError("No such train market", 404);
    // A wallet without enough play money gets the difference in the same transaction.
    const bal = await chain()
      .conn.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC, user))
      .then((b) => b.value.uiAmount ?? 0)
      .catch(() => 0);
    const topUp = bal < amount ? Math.ceil((amount - bal) * 100) / 100 : 0;
    if (topUp) limit("action-topup:global", 200, 3_600_000);
    const q = await buildBuy(m, user, amount, { topUpUsdc: topUp || undefined });
    return actionJson({
      type: "transaction",
      transaction: q.tx,
      message: `Covered: the ${r.std} pays you $${q.payout.toFixed(2)} if it is ${r.thresholdMin}+ minutes late. Watch it at ${url.origin}`,
    });
  } catch (e) {
    const msg = (e as Error).message ?? "error";
    return actionError(msg.slice(0, 200), /too many|limit/i.test(msg) ? 429 : 500);
  }
}
