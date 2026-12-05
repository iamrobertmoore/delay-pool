// The pool-result memo written on-chain after each pool is swept.
//   "DelayPool pool WHI 15:27>VIC r202612058086187: in 50.00 out 52.31 net +2.31"

export interface PoolResult {
  rid: string;
  from: string;
  to: string;
  std: string;
  deposited: number;
  returned: number;
  net: number;
  signature: string;
  at: number | null;
}

const POOL_RE = /DelayPool pool ([A-Z]{3}) (\d\d:\d\d)>([A-Z]{3}) r(\d{15}): in ([\d.]+) out ([\d.]+) net ([+-][\d.]+)/;

export function parsePoolMemo(memo: string): Omit<PoolResult, "signature" | "at"> | null {
  const m = POOL_RE.exec(memo);
  if (!m) return null;
  return { from: m[1]!, std: m[2]!, to: m[3]!, rid: m[4]!, deposited: Number(m[5]), returned: Number(m[6]), net: Number(m[7]) };
}

