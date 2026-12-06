import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell">
      <header className="top">
        <span className="brand">Delay Pool</span>
      </header>
      <section className="board" aria-label="Not found">
        <div className="boardhead">
          <h1>Not found</h1>
          <span className="clock">404</span>
        </div>
        <p className="empty">This service does not call here. Back to the departures for today&apos;s trains.</p>
        <div className="nre">
          <Link href="/">Departures</Link>
          <span>Delay Pool</span>
        </div>
      </section>
    </main>
  );
}
