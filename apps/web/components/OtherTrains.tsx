"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Board, BoardRow, OfferedTrain, TrainsReply } from "@/lib/types";
import { STATION_NAMES, searchStations } from "@/lib/stations";
import { cents, shortStation } from "@/lib/format";

const SAVED = "dp-other-route";

/** Why a train on the list cannot be opened, in a few words. */
function shortReason(r: string) {
  if (/minutes before departure/.test(r)) return "Leaves too soon to open";
  if (/forecasts/.test(r)) return "Forecast late: not sold";
  if (/cancelled/.test(r)) return "Cancelled";
  if (/already left/.test(r)) return "Departed";
  if (/four hours/.test(r)) return "Opens nearer the time";
  return r;
}

/**
 * Cover on any direct train in Great Britain: pick two stations, see the next trains with
 * a price each, tap one. A train nobody has opened yet gets its market there and then.
 */
export function OtherTrains({
  board,
  selected,
  onSelect,
  onOpened,
  slip,
  children,
}: {
  board: Board;
  selected: string | null;
  onSelect: (market: string) => void;
  onOpened: (row: BoardRow) => void;
  /** The cover slip, shown under this list on a phone when one of its trains is picked. */
  slip?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [reply, setReply] = useState<TrainsReply | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const cap = board.anyTrain;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as { from?: string; to?: string } | null;
      if (saved?.from && STATION_NAMES[saved.from]) setFrom(saved.from);
      if (saved?.to && STATION_NAMES[saved.to]) setTo(saved.to);
    } catch {
      /* nothing saved */
    }
  }, []);

  const load = useMemo(
    () => async (f: string, t: string, quiet = false) => {
      if (!quiet) { setLoading(true); setReply(null); }
      setErr(null);
      try {
        const res = await fetch(`/api/trains?from=${f}&to=${t}`, { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Trains unavailable.");
        setReply(body);
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!from || !to) { setReply(null); return; }
    try { localStorage.setItem(SAVED, JSON.stringify({ from, to })); } catch { /* private mode */ }
    if (from === to) { setErr("Pick two different stations."); setReply(null); return; }
    load(from, to);
    const id = setInterval(() => load(from, to, true), 45_000);
    return () => clearInterval(id);
  }, [from, to, load]);

  async function pick(t: OfferedTrain) {
    if (!from || !to) return;
    if (t.market) { onSelect(t.market); return; }
    setOpening(t.rid); setErr(null);
    try {
      const res = await fetch("/api/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from, to, rid: t.rid }) });
      const body = (await res.json()) as { market?: string; row?: BoardRow; error?: string };
      if (!res.ok || !body.market) throw new Error(body.error ?? "Could not open this train.");
      const market = body.market;
      // Mark the train open in this list straight away, so it never reads "Tap to open" again
      // while the list refreshes.
      setReply((r) => r && { ...r, trains: r.trains.map((x) => (x.rid === t.rid ? { ...x, market, state: "open", price: body.row?.price ?? x.price } : x)) });
      if (body.row) onOpened(body.row);
      onSelect(market);
      load(from, to, true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setOpening(null);
    }
  }

  const left = cap ? Math.max(0, cap.dailyCap - cap.openedToday) : 0;
  return (
    <section className="how other" aria-labelledby="other-h">
      <h2 id="other-h">Cover another train</h2>
      <p>
        Any direct train in Great Britain, up to four hours before it leaves. A route new to this board opens at <b>30¢</b> per $1 until it has a record of its own, and
        buyers move the price from there. It settles from National Rail&apos;s data the same way.
      </p>
      <div className="pick">
        <StationField label="From" crs={from} onPick={setFrom} />
        <button
          className="swap"
          aria-label="Swap stations"
          onClick={() => { setFrom(to); setTo(from); }}
          disabled={!from && !to}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 3v13M2.5 12.5 6 16l3.5-3.5M14 17V4M10.5 7.5 14 4l3.5 3.5" />
          </svg>
        </button>
        <StationField label="To" crs={to} onPick={setTo} />
      </div>
      {loading && <p className="empty">Reading the departure board...</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {reply && (
        <div className="offered" aria-label={`Trains from ${reply.fromName} to ${reply.toName}`}>
          <div className="cols" aria-hidden="true"><span>Time</span><span>To</span><span>Cover</span></div>
          {reply.trains.length === 0 && <p className="empty">No direct train from {reply.fromName} to {reply.toName} in the next four hours.</p>}
          {reply.trains.map((t) => {
            const can = !!t.market || !t.reason;
            const open = t.market ? t.state === "open" : !t.reason;
            const status = opening === t.rid
              ? "Opening cover on this train..."
              : t.market
                ? t.state === "open" ? (selected === t.market ? "Cover open: pick an amount below" : "Open for cover") : t.state === "closed" ? "Cover closed" : "Settled"
                : t.reason
                  ? shortReason(t.reason)
                  : `Tap to open cover${t.platform ? `, platform ${t.platform}` : ""}`;
            return (
              <button
                key={t.rid}
                className={`row ${open ? "open" : "closed"}`}
                aria-pressed={!!t.market && selected === t.market}
                disabled={!can || !!opening || (!t.market && left === 0)}
                onClick={() => pick(t)}
              >
                <span className="t">{t.std}</span>
                <span className="d">
                  {shortStation(reply.toName)}
                  <small>{status}</small>
                </span>
                <span className="p">
                  {open && t.price != null ? <>{cents(t.price)}<small>pays $1</small></> : <>closed</>}
                </span>
              </button>
            );
          })}
          {reply.record && reply.record.n > 0 && (
            <p className="note">This route on this board so far: late {reply.record.late} of {reply.record.n}.</p>
          )}
        </div>
      )}
      {slip}
      {cap && (
        <p className="note">
          {left > 0
            ? `Opening a train's market costs about 0.028 SOL, so up to ${cap.dailyCap} trains a day can be opened this way; ${left} left today.`
            : `Today's ${cap.dailyCap} trains opened on request are all taken; trains already open still work.`}
        </p>
      )}
      {children}
    </section>
  );
}

/** A station picker: type a name or a three-letter code, choose from the list. */
function StationField({ label, crs, onPick }: { label: string; crs: string | null; onPick: (crs: string | null) => void }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement | null>(null);
  useEffect(() => { setQ(crs ? STATION_NAMES[crs] ?? crs : ""); }, [crs]);
  const list = useMemo(() => (open ? searchStations(q) : []), [q, open]);
  const choose = (s: { crs: string; name: string }) => {
    setQ(s.name);
    setOpen(false);
    onPick(s.crs);
  };
  return (
    <div className="field">
      <label htmlFor={`${id}-in`}>{label}</label>
      <input
        id={`${id}-in`}
        ref={input}
        role="combobox"
        aria-expanded={open && list.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && list[hi] ? `${id}-${list[hi]!.crs}` : undefined}
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="go"
        placeholder="Station or code"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); if (crs) onPick(null); }}
        onFocus={(e) => { e.target.select(); setOpen(true); }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && list[hi]) { e.preventDefault(); choose(list[hi]!); input.current?.blur(); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && list.length > 0 && (
        <ul role="listbox" id={`${id}-list`} aria-label={`${label} station`}>
          {list.map((s, i) => (
            <li
              key={s.crs}
              id={`${id}-${s.crs}`}
              role="option"
              aria-selected={i === hi}
              onMouseEnter={() => setHi(i)}
              onMouseDown={(e) => { e.preventDefault(); choose(s); input.current?.blur(); }}
            >
              {s.name}
              <span>{s.crs}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
