import { BoardApp } from "@/components/BoardApp";
import { getBoard } from "@/lib/server/board";
import type { Board } from "@/lib/types";

// The board arrives with the page; the client keeps it fresh every 15 s.
export const revalidate = 15;

export default async function Page() {
  let initial: Board | null = null;
  try {
    initial = (await getBoard()).board;
  } catch {
    initial = null;
  }
  return <BoardApp initial={initial} />;
}
