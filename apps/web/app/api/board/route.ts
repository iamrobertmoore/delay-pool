import { getBoard } from "@/lib/server/board";
import { handle, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async () => json((await getBoard()).board));
