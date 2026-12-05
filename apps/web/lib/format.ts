export const money = (n: number) => (n < 10 ? `$${n.toFixed(2)}` : `$${n.toFixed(0)}`);

/** Price as the cost of $1 of cover, never below 1 cent. */
export const cents = (price: number) => `${Math.max(1, Math.round(price * 100))}¢`;

export const shortStation = (n: string) => n.replace("London ", "");

export function plusMinutes(hhmm: string, add: number) {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const t = (((h * 60 + m + add) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Turn wallet and program errors into a sentence a commuter can act on. */
export function friendly(m: string) {
  if (/SlippageExceeded|0x1777/.test(m)) return "The price moved. Try again.";
  if (/MarketExpired|has left/.test(m)) return "This train has left: cover is closed.";
  if (/User rejected|rejected the request/i.test(m)) return "Cancelled in the wallet.";
  if (/insufficient funds|custom program error: 0x1\b/i.test(m)) return "Not enough play money in this wallet.";
  return m.slice(0, 160);
}
