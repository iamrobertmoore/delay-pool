import "server-only";
import { isWhitstableRoute, runDate, type TrainMarket } from "@delay-pool/rail-resolver";

/** Cover on any train, opened on request. Off unless ANY_TRAIN=1. */
export const anyTrainEnabled = () => process.env.ANY_TRAIN === "1";

/** Markets opened on request in one UK day, across everyone. Each costs about 0.028 SOL. */
export const dailyCap = () => Math.max(0, Number(process.env.ANY_TRAIN_DAILY_CAP ?? 40) || 0);

/** Opening on request stops below this much operator SOL, so settling and payouts never run short. */
export const RESERVE_SOL = 0.3;

export const LIQUIDITY = 50;

const ukDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());

/** Markets opened on request today: today's markets on any route the scheduled job does not run. */
export const openedOnRequestToday = (markets: TrainMarket[]) =>
  markets.filter((m) => runDate(m.spec.rid) === ukDay() && !isWhitstableRoute(m.spec)).length;

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
