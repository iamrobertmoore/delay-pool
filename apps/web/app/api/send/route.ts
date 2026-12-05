import { relay } from "@/lib/server/tx";
import { HttpError, handle, json, limit } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const POST = handle(async (req: Request) => {
  const body = (await req.json()) as { tx?: string };
  if (typeof body.tx !== "string" || body.tx.length > 3000) throw new HttpError(400, "bad transaction");
  limit(`send:${req.headers.get("x-forwarded-for") ?? "local"}`, 30, 60_000);
  return json({ signature: await relay(body.tx) });
});
