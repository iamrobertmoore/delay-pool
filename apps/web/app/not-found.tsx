import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell">
      <section className="board" aria-label="Not found">
        <div className="boardhead">
          <span>PLATFORM ?</span>
          <span>404</span>
        </div>
        <p className="empty">This service does not call here. Back to the board for today&apos;s trains.</p>
        <div className="nre">
          <Link href="/">Departures</Link>
          <span>Delay Pool</span>
        </div>
      </section>
    </main>
  );
}
