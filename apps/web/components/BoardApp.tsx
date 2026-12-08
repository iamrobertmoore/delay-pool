"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Board, BoardRow, Me } from "@/lib/types";
import { burnerWallet, paidRecords, savePaid, signAndSend, solflareWallet, type AppWallet, type PaidRecord } from "@/lib/client/wallet";
import { cents, friendly, money, plusMinutes, shortStation } from "@/lib/format";
import { PoolLedger } from "./PoolLedger";
import { OtherTrains } from "./OtherTrains";
import { hm, laterSlots, ukNow } from "@/lib/schedule";

const AMOUNTS = [0.5, 1, 2];
const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
/** Realtime Trains, a free public site built on the same National Rail data: the train's run, to check the arrival. */
const realtimeTrains = (r: { from: string; to: string; date: string; std: string }) =>
  `https://www.realtimetrains.co.uk/search/detailed/gb-nr:${r.from}/to/gb-nr:${r.to}/${r.date}/${r.std.replace(":", "")}`;

function ukClock() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" }).format(new Date());
}
function ukDateLine() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long" }).format(new Date());
}
function ukToday(offsetDays = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(Date.now() + offsetDays * 86_400_000));
}

interface Quote { tx: string; yesOut: number; amountIn: number; at: number; market: string }

const FEE = 0.02;
/** The scheduled Whitstable routes; every other train on the board was opened on request. */
const WHITSTABLE = new Set(["WHI>VIC", "WHI>STP", "VIC>WHI", "STP>WHI"]);
const isWhitstable = (r: { from: string; to: string }) => WHITSTABLE.has(`${r.from}>${r.to}`);
/** "arrived 14:08:14 (+17m14s)" -> 17 */
const lateMinutes = (memo?: string) => Number(memo?.match(/\(\+(\d+)m/)?.[1] ?? NaN);
const wasCancelled = (memo?: string) => !!memo && /cancelled/.test(memo);
/** "was cancelled", "arrived 9 min late" or "arrived late", from the settlement memo. */
const howLate = (memo?: string) => {
  if (wasCancelled(memo)) return "was cancelled";
  const m = lateMinutes(memo);
  return `arrived ${Number.isFinite(m) ? `${m} min ` : ""}late`;
};

export function BoardApp({ initial }: { initial: Board | null }) {
  const [board, setBoard] = useState<Board | null>(initial);
  const [boardErr, setBoardErr] = useState<string | null>(null);
  const [wallet, setWallet] = useState<AppWallet | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [paid, setPaid] = useState<Record<string, PaidRecord>>({});
  const [tab, setTab] = useState<"up" | "down" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "ok covered" | "err"; text: string; sig?: string } | null>(null);
  const [clock, setClock] = useState("");
  const [dateLine, setDateLine] = useState("");
  const [showEarlier, setShowEarlier] = useState(false);
  const [funding, setFunding] = useState(false);
  // Why the $10 of play money did not arrive, when it did not.
  const [fundErr, setFundErr] = useState<string | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const claiming = useRef(new Set<string>());
  const panelRef = useRef<HTMLElement | null>(null);
  const tapped = useRef(false);
  const [slipInView, setSlipInView] = useState(true);
  // Trains opened on request here, shown until the board (cached for a few seconds) lists them.
  const [extraRows, setExtraRows] = useState<BoardRow[]>([]);
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 959px)");
    const on = () => setIsPhone(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // Board, refreshed every 15 s.
  const loadBoard = useCallback(async () => {
    try {
      const res = await fetch("/api/board", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "board unavailable");
      setBoard(body);
      setBoardErr(null);
    } catch (e) {
      setBoardErr((e as Error).message);
    }
  }, []);
  useEffect(() => {
    loadBoard();
    const id = setInterval(loadBoard, 15_000);
    setClock(ukClock());
    setDateLine(ukDateLine());
    const c = setInterval(() => setClock(ukClock()), 10_000);
    return () => { clearInterval(id); clearInterval(c); };
  }, [loadBoard]);

  // Wallet: a burner in this browser by default; Solflare on request.
  useEffect(() => {
    const w = burnerWallet();
    setWallet(w);
    setPaid(paidRecords());
    askStarter(w.publicKey.toBase58());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Ask for the $10 of play money. The server sends it only to a wallet holding under $1. */
  function askStarter(addr: string) {
    setFunding(true);
    setFundErr(null);
    fetch("/api/starter", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: addr }) })
      .then(async (r) => {
        const b = (await r.json().catch(() => ({}))) as { funded?: boolean; error?: string };
        if (!r.ok) throw new Error(r.status === 429 ? "Lots of people are asking for play money right now." : b.error ?? "The top-up did not go through.");
        if (!b.funded) setFunding(false);
      })
      .catch((e: Error) => { setFunding(false); setFundErr(e.message || "The top-up did not go through."); });
  }

  const loadMe = useCallback(async () => {
    if (!wallet) return;
    const res = await fetch(`/api/me?wallet=${wallet.publicKey.toBase58()}`, { cache: "no-store" });
    if (res.ok) setMe(await res.json());
  }, [wallet]);
  useEffect(() => {
    loadMe();
    const id = setInterval(loadMe, 15_000);
    return () => clearInterval(id);
  }, [loadMe, board?.generatedAt]);

  // While the play money is on its way, check every 2 s rather than every 15 s.
  useEffect(() => {
    if (!funding) return;
    if (me && me.usdc >= 1) { setFunding(false); setFundErr(null); return; }
    const id = setInterval(loadMe, 2_000);
    const stop = setTimeout(() => { setFunding(false); setFundErr("The play money has not arrived yet."); }, 45_000);
    return () => { clearInterval(id); clearTimeout(stop); };
  }, [funding, me, loadMe]);

  // Paid automatically: a burner wallet collects settled cover as soon as the app sees it.
  useEffect(() => {
    if (!wallet || wallet.kind !== "burner" || !me) return;
    for (const p of me.positions) {
      if (!p.claimable || claiming.current.has(p.market)) continue;
      claiming.current.add(p.market);
      (async () => {
        try {
          const res = await fetch("/api/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: wallet.publicKey.toBase58(), market: p.market }) });
          const body = await res.json();
          if (!res.ok) throw new Error(body.error);
          const sig = await signAndSend(wallet, body.tx);
          savePaid(p.market, { amount: p.yes, signature: sig, at: Date.now() });
          setPaid(paidRecords());
          loadMe();
        } catch {
          claiming.current.delete(p.market);
        }
      })();
    }
  }, [me, wallet, loadMe]);

  // On a phone the slip sits below the trains; until it scrolls into view, a bar at the
  // bottom of the screen carries the same button. A callback ref, because the slip moves
  // when a train from "Cover another train" is picked.
  const slipIo = useRef<IntersectionObserver | null>(null);
  const slipRef = useCallback((el: HTMLDivElement | null) => {
    slipIo.current?.disconnect();
    slipIo.current = null;
    if (!el || typeof IntersectionObserver === "undefined") return;
    slipIo.current = new IntersectionObserver(([e]) => setSlipInView(!!e?.isIntersecting), { rootMargin: "0px 0px -40px 0px" });
    slipIo.current.observe(el);
  }, []);

  const today = ukToday();
  const boardRows = useMemo(() => {
    const rs = board?.rows ?? [];
    const extra = extraRows.filter((x) => !rs.some((r) => r.market === x.market));
    return extra.length ? [...rs, ...extra] : rs;
  }, [board, extraRows]);
  const rowsToday = useMemo(() => boardRows.filter((r) => r.date === today), [boardRows, today]);
  const rowsYesterday = useMemo(() => boardRows.filter((r) => r.date === ukToday(-1)), [boardRows]);
  const up = rowsToday.filter((r) => isWhitstable(r) && r.from === "WHI");
  const down = rowsToday.filter((r) => isWhitstable(r) && r.to === "WHI");
  const otherToday = rowsToday.filter((r) => !isWhitstable(r));
  const activeTab = tab ?? (down.some((r) => r.state === "open") && !up.some((r) => r.state === "open") ? "down" : up.length || !down.length ? "up" : "down");
  const tabRows = activeTab === "up" ? up : down;
  // The latest settled train anywhere feeds the ticker line under the board. The board
  // itself lists only today's trains in the chosen direction: yesterday's live in their
  // own section below, so they never read as an answer for today.
  const latestOf = (rs: BoardRow[]) => {
    const settled = rs.filter((r) => r.state === "late" || r.state === "on_time");
    return (
      [...settled].reverse().find((r) => r.state === "late" && r.cover === "held") ??
      [...settled].reverse().find((r) => r.state === "late") ??
      settled[settled.length - 1] ??
      null
    );
  };
  const latest = latestOf(board?.rows ?? []);
  const latestHere = latestOf(tabRows);
  const allRows = tabRows;
  // Earlier settled trains fold away so today's open trains and the buy slip stay near
  // the top; the latest settled train in this direction stays on the board.
  const earlier = allRows.filter((r) => (r.state === "late" || r.state === "on_time") && r.market !== latestHere?.market);
  const rows = showEarlier ? allRows : allRows.filter((r) => !earlier.includes(r));
  const earlierLate = earlier.filter((r) => r.state === "late").length;
  const earlierPaid = earlier.filter((r) => r.state === "late" && r.cover === "held").length;
  const flipMarket = latestHere?.state === "late" && latestHere.cover === "held" ? latestHere.market : null;
  // With nothing open (overnight, between peaks) the panel shows the latest settled train
  // and its on-chain record, rather than standing empty.
  const anyOpen = (board?.rows ?? []).some((r) => r.state === "open");
  const sel = boardRows.find((r) => r.market === selected) ?? tabRows.find((r) => r.state === "open") ?? latestHere ?? null;
  // When the next trains in this direction open for cover: one train an hour, four hours ahead.
  const slots = useMemo(() => {
    if (!board || !clock) return [];
    const taken = new Set(tabRows.map((r) => Number(r.std.slice(0, 2))));
    return laterSlots(activeTab, ukNow(), taken);
  }, [board, clock, activeTab, tabRows.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const openHere = tabRows.some((r) => r.state === "open");

  // On a phone the details sit below the board: after a tap, bring them into view.
  useEffect(() => {
    if (!tapped.current) return;
    tapped.current = false;
    const el = panelRef.current;
    if (!el || window.matchMedia("(min-width: 960px)").matches) return;
    const top = el.getBoundingClientRect().top;
    if (top > window.innerHeight - 120 || top < 0) {
      window.scrollTo({ top: window.scrollY + top - 12, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, [selected]);
  const estimate = sel?.state === "open" && sel.price ? (amount * (1 - FEE)) / sel.price : null;
  // When neither today nor yesterday had a payout, the line points to the latest one from any day.
  const payout = !(latest?.state === "late" && latest.cover === "held") ? board?.lastPayout : undefined;
  const dayOf = (date: string) =>
    date === today
      ? ""
      : date === ukToday(-1)
        ? " yesterday"
        : ` on ${new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00Z`))}`;
  const trainName = (r: { std: string; to: string; fromName: string; toName: string }) =>
    `The ${r.std} ${r.to === "WHI" ? `from ${shortStation(r.fromName)}` : `to ${shortStation(r.toName)}`}`;
  const ticker = payout
    ? `${trainName(payout)}${dayOf(payout.date)} ${howLate(payout.memo)}. Cover paid out.`
    : latest
      ? `${trainName(latest)}${dayOf(latest.date)} ${latest.state === "late" ? howLate(latest.settlement?.memo) : "arrived on time"}. ${outcomeLine(latest)}`
      : null;
  const position = me?.positions.find((p) => p.market === sel?.market);

  // Quote for the selected train and amount: the exact cover, by simulation on the server.
  useEffect(() => {
    setQuote(null);
    setQuoteErr(null);
    if (!wallet || !sel || sel.state !== "open" || !me || me.usdc < amount) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/buy", { method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: wallet.publicKey.toBase58(), market: sel.market, amount }) });
        const body = await res.json();
        if (res.ok) setQuote({ ...body, at: Date.now(), market: sel.market });
        else setQuoteErr(friendly(body.error ?? "quote unavailable"));
      } catch (e) {
        if ((e as Error).name !== "AbortError") setQuoteErr("Could not get a quote. Check your connection.");
      }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [wallet, sel?.market, sel?.state, amount, me?.usdc]); // eslint-disable-line react-hooks/exhaustive-deps

  async function buy() {
    if (!wallet || !sel) return;
    setBusy("buy"); setMsg(null);
    try {
      let q = quote;
      if (!q || q.market !== sel.market || Date.now() - q.at > 40_000) {
        const res = await fetch("/api/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: wallet.publicKey.toBase58(), market: sel.market, amount }) });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        q = { ...body, at: Date.now(), market: sel.market };
      }
      const sig = await signAndSend(wallet, q!.tx);
      setMsg({ kind: "ok covered", text: `Covered. Pays ${money(q!.yesOut)} if the ${sel.std} is ${sel.thresholdMin}+ min late.`, sig });
      loadMe(); loadBoard();
    } catch (e) {
      setMsg({ kind: "err", text: friendly((e as Error).message) });
    } finally { setBusy(null); }
  }

  async function collect(market: string, amountYes: number) {
    if (!wallet) return;
    setBusy("claim"); setMsg(null);
    try {
      const res = await fetch("/api/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: wallet.publicKey.toBase58(), market }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      const sig = await signAndSend(wallet, body.tx);
      savePaid(market, { amount: amountYes, signature: sig, at: Date.now() });
      setPaid(paidRecords());
      setMsg({ kind: "ok", text: `Paid ${money(amountYes)}.`, sig });
      loadMe();
    } catch (e) {
      setMsg({ kind: "err", text: friendly((e as Error).message) });
    } finally { setBusy(null); }
  }

  async function useSolflare() {
    setBusy("connect"); setMsg(null);
    try {
      const w = await solflareWallet();
      setWallet(w);
      askStarter(w.publicKey.toBase58());
    } catch (e) {
      setMsg({ kind: "err", text: `Solflare: ${(e as Error).message}` });
    } finally { setBusy(null); }
  }

  // On a phone, a train picked under "Cover another train" gets its slip right below that
  // list, next to the tapped train, rather than back up beside the Whitstable board.
  const slipBelow = isPhone && !!sel && !isWhitstable(sel);
  const slip = sel ? (
        <section className="panel" aria-live="polite" ref={panelRef}>
          <h2>
            {sel.std} {shortStation(sel.fromName)} to {shortStation(sel.toName)}
            {sel.live?.sta ? `, due ${sel.live.sta}` : ""}
          </h2>
          {sel.state === "open" && (
            <>
              <p>
                If it arrives {sel.live?.sta ? <b>{plusMinutes(sel.live.sta, sel.thresholdMin)} or later</b> : <b>{sel.thresholdMin} min late or more</b>}, or is cancelled, your payout is ready minutes after it gets in, and this page collects it into your wallet whenever it is open. Cover closes as it leaves at {sel.std}, or earlier if live data forecasts a delay.
              </p>
              {sel.live?.status && <p className="note">Live: {sel.live.status}</p>}
              {board && (() => {
                const rec = isWhitstable(sel) ? (sel.from === "WHI" ? board.stats.record.up : board.stats.record.down) : board.stats.record.routes?.[`${sel.from}>${sel.to}`];
                if (!isWhitstable(sel) && !rec?.n)
                  return <p className="note">New route on this board: it opened at {cents(sel.openPrice ?? 0.3)}, the starting price until the route has a record of its own.</p>;
                return rec && rec.n > 0 ? (
                  <p className="note">
                    {isWhitstable(sel) ? "Trains this way" : "This route"} on this board: late {rec.late} of {rec.n}.{sel.openPrice != null && <> This train opened at {cents(sel.openPrice)}.</>}
                  </p>
                ) : null;
              })()}
              <div ref={slipRef}>
              <div className="amounts" role="group" aria-label="Cover amount">
                {AMOUNTS.map((a) => (
                  <button key={a} aria-pressed={amount === a} onClick={() => setAmount(a)}>{money(a)}</button>
                ))}
              </div>
              {funding && (!me || me.usdc < amount) ? (
                <button className="cta waiting" disabled>Adding $10 of play money...</button>
              ) : (
                <button className="cta" onClick={buy} disabled={!!busy || !me || me.usdc < amount}>
                  {busy === "buy"
                    ? "Covering..."
                    : quote && quote.market === sel.market
                      ? `Cover for ${money(amount)}, pays ${money(quote.yesOut)}`
                      : estimate
                        ? `Cover for ${money(amount)}, pays about ${money(estimate)}`
                        : `Cover for ${money(amount)}`}
                </button>
              )}
              </div>
              {quoteErr && <p className="err">{quoteErr}</p>}
              {!funding && me && me.usdc < amount && (
                me.usdc < 1 ? (
                  <p className="note" role="status">
                    {fundErr ?? "Your wallet is empty."} <button className="linkish" onClick={() => wallet && askStarter(wallet.publicKey.toBase58())}>Add $10 of play money</button>
                  </p>
                ) : (
                  <p className="note">Your wallet has {money(me.usdc)}; pick a smaller amount.</p>
                )
              )}
            </>
          )}
          {sel.state === "closed" && (
            <p>
              {sel.suspended
                ? `Cover closed early: ${sel.live?.cancelled ? "live data shows it cancelled" : `live data already forecasts it ${sel.live?.delayMin} min late`}, so cover on a delay everyone can see is no longer sold. It still settles from the actual arrival time.`
                : `Departed. ${sel.live?.status ?? "Waiting for arrival."} Settles from the actual arrival time.`}
            </p>
          )}
          {(sel.state === "late" || sel.state === "on_time") && (
            <>
              <p>{sel.state === "late" ? (wasCancelled(sel.settlement?.memo) ? "Cancelled. " : "Arrived late. ") : "Arrived on time. "}{outcomeLine(sel)}</p>
              {sel.settlement && (
                <p className="note">
                  On-chain record: {sel.settlement.memo.replace(/^DelayPool /, "")}{" "}
                  <a href={explorerTx(sel.settlement.signature)} target="_blank" rel="noreferrer">View settlement</a>. Check the arrival yourself on{" "}
                  <a href={realtimeTrains(sel)} target="_blank" rel="noreferrer">Realtime Trains</a>, a free site built on the same National Rail data.
                </p>
              )}
            </>
          )}
          {position && position.yes > 0 && sel.state !== "late" && (
            <p className="note">Your cover on this train: <b>pays {money(position.yes)}</b>{sel.state === "on_time" ? " (not paid: it ran on time)" : ""}.</p>
          )}
          {position?.claimable && wallet?.kind === "solflare" && (
            <button className="cta" onClick={() => collect(sel.market, position.yes)} disabled={!!busy}>Collect {money(position.yes)}</button>
          )}
          {paid[sel.market] && (
            <p className="ok">You were paid {money(paid[sel.market]!.amount)}. <a href={explorerTx(paid[sel.market]!.signature)} target="_blank" rel="noreferrer">View payment</a></p>
          )}
          {msg && (
            <p className={msg.kind}>
              {msg.text} {msg.sig && <a href={explorerTx(msg.sig)} target="_blank" rel="noreferrer">View transaction</a>}
            </p>
          )}
          {!openHere && slots[0] && isWhitstable(sel) && (
            <p className="note">
              {anyOpen ? `Nothing open ${activeTab === "up" ? "to London" : "home"} right now; the other direction has trains open.` : "No train is open for cover right now."} The next one opens{" "}
              {slots[0].day === "tomorrow" ? "tomorrow " : ""}between <b className="num">{hm(slots[0].opensAt)}</b> and <b className="num">{hm(slots[0].opensBy)}</b>.
            </p>
          )}
          <p className="note">Delay Repay: from <b>15 min</b>, by claim form with ticket evidence. Delay Pool: from <b>{sel.thresholdMin} min</b>, minutes after arrival, nothing to fill in.</p>
        </section>
  ) : null;

  return (
    <main className="shell">
      <header className="top">
        <span className="brand">Delay Pool</span>
        <span className="wallet" title={wallet?.publicKey.toBase58()}>
          {wallet?.kind === "solflare" ? "Solflare demo balance" : "Demo balance"} <b>{me ? money(me.usdc) : "..."}</b>
        </span>
      </header>

      <section className="board" aria-label="Departures with cover prices">
        <div className="boardhead">
          <h1>Departures</h1>
          <span className="clock" aria-label={`Time in the UK: ${clock}`}>{clock}</span>
        </div>
        <p className="route">
          {activeTab === "up" ? "Whitstable to London" : "London to Whitstable"}
          {dateLine && `, ${dateLine}`}
        </p>
        <div className="tabs" role="group" aria-label="Direction">
          <button aria-pressed={activeTab === "up"} onClick={() => { setTab("up"); setSelected(null); }}>To London</button>
          <button aria-pressed={activeTab === "down"} onClick={() => { setTab("down"); setSelected(null); }}>Home to Whitstable</button>
        </div>
        <div className="cols" aria-hidden="true"><span>Time</span><span>{activeTab === "up" ? "To" : "From"}</span><span>Cover</span></div>
        {!board && !boardErr && <p className="empty">Reading the board...</p>}
        {boardErr && <p className="empty">Board unavailable: {boardErr}</p>}
        {earlier.length > 0 && (
          <button className="earlier" aria-expanded={showEarlier} onClick={() => setShowEarlier((v) => !v)}>
            <span>
              {earlier.length} earlier {earlier.length === 1 ? "train" : "trains"} settled
              {earlierLate ? `, ${earlierLate} late${earlierPaid ? `, ${earlierPaid} paid out` : ""}` : ", all on time"}
            </span>
            <b>{showEarlier ? "Hide" : "Show"}</b>
          </button>
        )}
        {board && rows.length === 0 && (
          <p className="empty">{activeTab === "up" ? "No train to London" : "No train home"} is open for cover yet today.</p>
        )}
        {rows.map((r) => (
          <Row
            key={r.market}
            r={r}
            day={r.date === today ? undefined : "YDAY"}
            flip={r.market === flipMarket}
            cross={activeTab === "up" ? r.to === "WHI" : r.from === "WHI"}
            active={sel?.market === r.market}
            onSelect={() => { tapped.current = true; setSelected(r.market); }}
            mine={me?.positions.find((p) => p.market === r.market)?.yes}
            paid={paid[r.market]}
          />
        ))}
        {board && slots.length > 0 && (
          <div className="later" aria-label="Cover opening later">
            <h3>{slots[0]!.day === "tomorrow" ? "Cover opens tomorrow" : openHere ? "Later trains" : "Cover opens later"}</h3>
            <ul>
              {slots.map((s) => (
                <li key={`${s.day}${s.from}`}>
                  <span className="num">{hm(s.from)} to {hm(s.to)}</span>
                  <span>{s.opensAt <= ukNow().minutes && s.day === "today" ? <>Cover opens by <b className="num">{hm(s.opensBy)}</b></> : <>Cover opens <b className="num">{hm(s.opensAt)}</b> to <b className="num">{hm(s.opensBy)}</b></>}</span>
                </li>
              ))}
            </ul>
            <p>One train an hour, opened about four hours before it leaves.</p>
          </div>
        )}
        {ticker && (payout || latest) && (
          <p className={`notice ${payout ? "late" : latest!.state}`}>
            <b>{payout ? "PAID" : latest!.state === "late" ? (latest!.cover === "held" ? "PAID" : "LATE") : "ON TIME"}</b>
            <span>
              {ticker}
              {payout?.signature && (
                <>
                  {" "}
                  <a href={explorerTx(payout.signature)} target="_blank" rel="noreferrer">
                    View settlement
                  </a>
                </>
              )}
            </span>
          </p>
        )}
        <div className="nre">
          <a href="https://www.nationalrail.co.uk/" target="_blank" rel="noreferrer">Powered by National Rail Enquiries</a>
          <span>Unofficial, not endorsed by National Rail</span>
        </div>
      </section>

      <aside className="side">
      {!sel && board && (
        <section className="panel" aria-live="polite">
          <h2>{activeTab === "up" ? "To London" : "Home to Whitstable"}: nothing open yet</h2>
          {slots[0] && (
            <p>
              The next train {activeTab === "up" ? "to London" : "home"} opens for cover {slots[0].day === "tomorrow" ? "tomorrow " : ""}between <b className="num">{hm(slots[0].opensAt)}</b> and <b className="num">{hm(slots[0].opensBy)}</b>,
              four hours before it leaves, for a departure between {hm(slots[0].from)} and {hm(slots[0].to)}. Come back then, or try the other direction.
            </p>
          )}
          <p className="note">Delay Repay: from <b>15 min</b>, by claim form with ticket evidence. Delay Pool: from <b>5 min</b>, minutes after arrival, nothing to fill in.</p>
        </section>
      )}
      {!slipBelow && slip}
      <p className="legal">Devnet demonstration. Not a regulated product and not available as a financial service.</p>
      </aside>

      <div className="rest">

      {board?.anyTrain && (
        <OtherTrains
          board={board}
          selected={selected}
          onSelect={(m) => { tapped.current = true; setSelected(m); }}
          onOpened={(row) => setExtraRows((xs) => [...xs.filter((x) => x.market !== row.market), row])}
          slip={slipBelow ? slip : null}
        >
          {otherToday.length > 0 && (
            <div className="covered">
              <h3>Other trains covered today</h3>
              {otherToday.map((r) => (
                <Row
                  key={r.market}
                  r={r}
                  label={`${shortStation(r.fromName)} to ${shortStation(r.toName)}`}
                  active={sel?.market === r.market}
                  onSelect={() => { tapped.current = true; setSelected(r.market); }}
                  mine={me?.positions.find((p) => p.market === r.market)?.yes}
                  paid={paid[r.market]}
                />
              ))}
            </div>
          )}
        </OtherTrains>
      )}

      {rowsYesterday.length > 0 && (
        <section className="how" aria-label="Yesterday's trains">
          <h2>Yesterday</h2>
          <ul className="yesterday">
            {rowsYesterday.map((r) => (
              <li key={r.market} className={r.state}>
                <span className="num">{r.std}</span>
                <span>{!isWhitstable(r) ? `${shortStation(r.fromName)} to ${shortStation(r.toName)}` : r.to === "WHI" ? `from ${shortStation(r.fromName)}` : `to ${shortStation(r.toName)}`}</span>
                {r.settlement ? (
                  <a href={explorerTx(r.settlement.signature)} target="_blank" rel="noreferrer">
                    {yesterdayLabel(r)}
                  </a>
                ) : (
                  <span>{r.state === "late" || r.state === "on_time" ? yesterdayLabel(r) : "Awaiting"}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="how" aria-label="How it works">
        <h2>How it works</h2>
        <p>
          Each train is its own market on Solana. The price is what each $1 of payout costs: at <b>26¢</b>, every 26¢ you spend pays $1 if the train arrives 5
          minutes late or more, or is cancelled. Each new train opens near the rate trains in its direction have run late on this board, and buyers move it from there.
          {board && board.stats.record.up.n + board.stats.record.down.n > 0 && (
            <> So far: to London, late {board.stats.record.up.late} of {board.stats.record.up.n}; home, late {board.stats.record.down.late} of {board.stats.record.down.n}.</>
          )}
        </p>
        <p>The other side is a pool. Liquidity providers fund each train and keep the cover when trains run on time. Half of the 2% fee on every purchase goes to the market creator.</p>
        <p>A settlement job reads the actual arrival time from National Rail&apos;s live data, to the second, and settles the market with that evidence written on-chain beside it. The payout is ready within minutes of arrival, and this page collects it into your wallet.</p>
        {board && board.stats.markets > 0 && (
          <p>
            Since 5 December: <b>{board.stats.markets} trains opened for cover</b>, {board.stats.settled} settled, {board.stats.late} ran late or were cancelled, and{" "}
            {board.stats.paid === 1 ? "1 of those paid out" : `${board.stats.paid} of those paid out`} to wallets holding cover. On the other late trains nobody held cover, so
            nothing was paid. Every buyer so far is one of my test wallets; from 8 December one of them spends $1 on cover on every train.
            {board.stats.openPool > 0 && <> {money(board.stats.openPool)} sits in today&apos;s open pools.</>}
          </p>
        )}
        <p>Why Solana: settling a train and paying everyone costs a fraction of a cent and takes about a second. A 26¢ purchase can&apos;t sensibly be taken by card, where a UK card payment costs 20p or more in fees; here it costs about 0.00001 SOL, and my server pays it. Opening a train&apos;s market costs about 0.028 SOL once, so {board?.anyTrain ? "a train gets one when commuters ride it or someone asks for it" : "only the trains commuters actually ride get one"}.</p>
      </section>

      <PoolLedger board={board} />

      <p className="legal">
        Play money on Solana devnet. Your wallet:{" "}
        {wallet ? `${wallet.publicKey.toBase58().slice(0, 4)}...${wallet.publicKey.toBase58().slice(-4)}` : "..."}
        {wallet?.kind === "burner" && <> · <button className="linkish" onClick={useSolflare} disabled={busy === "connect"}>Use Solflare instead</button></>}
      </p>
      </div>

      {sel?.state === "open" && !slipInView && (
        <div className="buybar">
          {funding && (!me || me.usdc < amount) ? (
            <button className="cta waiting" disabled>Adding $10 of play money...</button>
          ) : (
          <button className="cta" onClick={buy} disabled={!!busy || !me || me.usdc < amount}>
            {busy === "buy"
              ? "Covering..."
              : `Cover the ${sel.std} for ${money(amount)}${quote && quote.market === sel.market ? `, pays ${money(quote.yesOut)}` : estimate ? `, pays about ${money(estimate)}` : ""}`}
          </button>
          )}
          <p>Devnet play money. Not a financial service.</p>
        </div>
      )}
    </main>
  );
}

/** What happened to the money on a settled train, from the pool's own result memo. */
function outcomeLine(r: BoardRow): string {
  if (r.state === "late") return r.cover === "held" ? "Cover paid out." : r.cover === "none" ? "Nobody held cover on it, so nothing was paid." : "Paying out.";
  return r.cover === "held" ? "The pool kept the cover." : r.cover === "none" ? "Nobody held cover on it." : "Settled.";
}

function yesterdayLabel(r: BoardRow): string {
  if (r.state === "late") {
    const what = wasCancelled(r.settlement?.memo) ? "Cancelled" : "Late";
    return r.cover === "held" ? `${what}, paid` : `${what}, no cover held`;
  }
  return "On time";
}

function Row({ r, day, flip, cross, active, onSelect, mine, paid, label }: { r: BoardRow; label?: string; day?: string; flip?: boolean; cross?: boolean; active: boolean; onSelect: () => void; mine?: number; paid?: PaidRecord }) {
  const place = shortStation(r.to === "WHI" ? r.fromName : r.toName);
  // A pinned train from the other direction says which way it ran.
  const dest = label ?? (cross ? (r.to === "WHI" ? `From ${place}` : `To ${place}`) : place);
  // On load the latest late train replays its settlement: it shows DUE, then the
  // stamp lands on its price.
  const [replay, setReplay] = useState(!!flip);
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    if (!flip) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setReplay(false); return; }
    const t = setTimeout(() => { setReplay(false); setLanded(true); }, 1200);
    return () => clearTimeout(t);
  }, [flip]);
  const arrived = r.settlement?.memo.match(/arrived (\d\d:\d\d)/)?.[1];
  const mins = lateMinutes(r.settlement?.memo);
  const status = replay
    ? "Arriving"
    : r.state === "late" || r.state === "on_time"
      ? arrived
        ? `Arrived ${arrived}, ${r.state === "late" ? (Number.isFinite(mins) ? `${mins} min late` : "late") : "on time"}`
        : r.state === "late" ? (wasCancelled(r.settlement?.memo) ? "Cancelled" : "Late") : "On time"
      : r.state === "closed" ? r.live?.status ?? "Departed" : r.live?.status ?? `Cover if ${r.thresholdMin}+ min late`;
  const state = replay ? "open" : r.state;
  let price: React.ReactNode = <>closed</>;
  if (replay) price = <>DUE<small>arriving</small></>;
  else if (r.state === "open" && r.price != null) price = <>{cents(r.price)}<small>pays $1</small></>;
  else if (r.state === "late" && r.cover === "held")
    price = (
      <span className={`stamp${landed ? " land" : ""}`}>
        LATE: PAID{paid && <small>you {money(paid.amount)}</small>}
      </span>
    );
  else if (r.state === "late") price = <>LATE<small>{r.cover === "none" ? "no cover held" : "settling"}</small></>;
  else if (r.state === "on_time") price = <>ON TIME<small>{r.cover === "held" ? "pool kept" : "settled"}</small></>;
  return (
    <button className={`row ${state}`} aria-pressed={active} onClick={onSelect}>
      <span className="t">{r.std}{day && <i className="day">{day}</i>}</span>
      <span className="d">
        {dest}
        <small className={mine ? "mine" : undefined}>{mine && r.state !== "late" ? `Your cover pays ${money(mine)}` : status}</small>
      </span>
      <span className="p">{price}</span>
    </button>
  );
}
