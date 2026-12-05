// A pm-AMM market name holds at most 64 bytes. We store the whole question in it so
// the chain alone says what each market is: no database needed to settle it.
//   "WHI 07:42>VIC late 5m+ r202612078012345"

export interface TrainMarketSpec {
  from: string; // CRS
  to: string; // CRS
  std: string; // "HH:MM" scheduled departure from `from`, UK local
  thresholdMin: number;
  rid: string; // Darwin RID, 15 digits, starts with the running date YYYYMMDD
}

const RE = /^([A-Z]{3}) (\d{2}:\d{2})>([A-Z]{3}) late (\d{1,3})m\+ r(\d{15})$/;

export function encodeMarketName(s: TrainMarketSpec): string {
  const name = `${s.from} ${s.std}>${s.to} late ${s.thresholdMin}m+ r${s.rid}`;
  if (!RE.test(name)) throw new Error(`cannot encode market name from ${JSON.stringify(s)}`);
  if (new TextEncoder().encode(name).length > 64) throw new Error("market name over 64 bytes");
  return name;
}

export function parseMarketName(name: string): TrainMarketSpec | null {
  const m = RE.exec(name.trim());
  if (!m) return null;
  return { from: m[1]!, std: m[2]!, to: m[3]!, thresholdMin: Number(m[4]), rid: m[5]! };
}

/** Running date of the train, "YYYY-MM-DD", from its RID. */
export function runDate(rid: string): string {
  return `${rid.slice(0, 4)}-${rid.slice(4, 6)}-${rid.slice(6, 8)}`;
}
