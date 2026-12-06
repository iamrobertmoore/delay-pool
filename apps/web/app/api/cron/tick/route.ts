import { runTick } from "@delay-pool/rail-resolver";
import { chain } from "@/lib/server/chain";
import { getBoard } from "@/lib/server/board";
import { HttpError, handle, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Called by the scheduler with `Authorization: Bearer $CRON_SECRET`. */
export const GET = handle(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "unauthorised");
  const { client, rail } = chain();
  const report = await runTick(client, rail, {
    thresholdMin: Number(process.env.THRESHOLD_MIN ?? 5),
    liquidity: Number(process.env.LIQUIDITY ?? 50),
    maxNew: Number(process.env.MAX_NEW ?? 3),
    maxPerDay: Number(process.env.MAX_PER_DAY ?? 20),
    perHour: Number(process.env.PER_HOUR ?? 1),
    allTrains: process.env.ALL_TRAINS === "1",
    reserveSol: Number(process.env.RESERVE_SOL ?? 0.06),
    faucetUrl: process.env.FAUCET_URL ?? "https://pm-amm-devnet.vercel.app/api/faucet",
  });
  await getBoard(true);
  return json(report);
});
