"use client";
import { useEffect, useState } from "react";
import type { Board, PoolLedger as Ledger } from "@/lib/types";
import { money, shortStation } from "@/lib/format";
import { stationName } from "@/lib/stations";

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${money(Math.abs(n))}`;
const explorer = (kind: "tx" | "address", id: string) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;

/** The other side of every cover: what the pool put in and got back, train by train, read from on-chain memos. */
export function PoolLedger({ board }: { board: Board | null }) {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/pool", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((b) => b && setLedger(b)).catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  // Trains nobody bought cover on put in and got back the same amount: one line for all of them.
  const quiet = ledger ? ledger.results.filter((r) => Math.abs(r.net) < 0.005) : [];
  return (
    <section className="how" aria-label="The pool">
      <h2>The pool</h2>
      <p>
        Every train&apos;s cover is paid from a pool. The pool puts up money when a market opens{board && board.stats.openPool > 0 ? ` (${money(board.stats.openPool)} in today's open pools)` : ""}, collects what commuters pay for cover, pays out when a
        train is late, and keeps the rest when it runs on time. These are its results, as written on-chain after each settlement.
      </p>
      {ledger && ledger.results.length > 0 && (
        <table className="ledger">
          <caption className="sr">Pool result per train</caption>
          <thead>
            <tr><th scope="col">Train</th><th scope="col">In</th><th scope="col">Out</th><th scope="col">Result</th></tr>
          </thead>
          <tbody>
            {ledger.results.filter((r) => Math.abs(r.net) >= 0.005).map((r) => (
              <tr key={r.signature}>
                <td>
                  <a href={explorer("tx", r.signature)} target="_blank" rel="noreferrer">
                    {r.rid.slice(6, 8)}/{r.rid.slice(4, 6)} {r.std} {shortStation(stationName(r.to === "WHI" ? r.from : r.to))}
                  </a>
                </td>
                <td>{money(r.deposited)}</td>
                <td>{money(r.returned)}</td>
                <td>{signed(r.net)}</td>
              </tr>
            ))}
            {quiet.length > 0 && (
              <tr className="quiet">
                <td>{quiet.length} more trains where nobody bought cover</td>
                <td>{money(quiet.reduce((s, r) => s + r.deposited, 0))}</td>
                <td>{money(quiet.reduce((s, r) => s + r.returned, 0))}</td>
                <td>{signed(0)}</td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All {ledger.pools} trains</th>
              <td>{money(ledger.deposited)}</td>
              <td>{money(ledger.deposited + ledger.net)}</td>
              <td>
                {signed(ledger.net)}
                <small>{`${ledger.returnPct > 0 ? "+" : ""}${ledger.returnPct.toFixed(2)}%`}</small>
              </td>
            </tr>
          </tfoot>
        </table>
      )}
      {ledger && ledger.results.length === 0 && <p>No pool has settled yet: the first results land minutes after today&apos;s first covered train arrives.</p>}
      {ledger && (
        <p>
          Pool operator and market creator:{" "}
          <a href={explorer("address", ledger.operator)} target="_blank" rel="noreferrer">{ledger.operator.slice(0, 4)}...{ledger.operator.slice(-4)}</a>. It also
          earns half of the 2% fee on every purchase, as the market creator.
        </p>
      )}
    </section>
  );
}
