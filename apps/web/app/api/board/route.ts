import { getBoard } from "@/lib/server/board";
import { NextResponse } from "next/server";
import { handle } from "@/lib/server/http";

export const dynamic = "force-dynamic";

// The board is the same for every visitor, so let the edge cache it briefly: a crowd of
// visitors then costs the RPC one read every few seconds, not one each.
export const GET = handle(async () =>
  NextResponse.json((await getBoard()).board, { headers: { "cache-control": "public, max-age=0, s-maxage=10, stale-while-revalidate=60" } }),
);
