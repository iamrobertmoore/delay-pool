// Minimal client for National Rail Darwin data through a Huxley 2 style JSON API.
// The same shapes come back from a self-hosted Huxley 2 in front of the Rail Data
// Marketplace staff feed (LDBSVWS), so switching source is a base URL and a key.

export interface CallingPoint {
  crs: string | null;
  tiploc: string;
  sta: string | null;
  eta: string | null;
  ata: string | null;
  std: string | null;
  etd: string | null;
  atd: string | null;
  isCancelled: boolean;
}

export interface ServiceDetails {
  rid: string;
  uid?: string;
  operatorCode?: string;
  cancelReason?: unknown;
  delayReason?: unknown;
  generatedAt?: string;
  locations: CallingPoint[];
}

export interface BoardService {
  rid: string;
  std: string;
  etd: string | null;
  atd: string | null;
  sta: string | null;
  ata: string | null;
  isCancelled: boolean;
  operatorCode: string;
  platform?: string | null;
}

export interface RailSource {
  /** Departures from `from` calling at `to`, scheduled within [now+offsetMin, now+offsetMin+windowMin]. */
  departures(from: string, to: string, offsetMin: number, windowMin: number): Promise<BoardService[]>;
  /** Full calling pattern with actual times, by Darwin RID. Null when Darwin no longer holds it. */
  service(rid: string): Promise<ServiceDetails | null>;
}

export interface HuxleyOptions {
  baseUrl: string;
  /** Sent as `x-apikey` when set (Rail Data Marketplace). */
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));

export function huxleySource(opts: HuxleyOptions): RailSource {
  const f = opts.fetchImpl ?? fetch;
  const base = opts.baseUrl.replace(/\/$/, "");
  async function get(path: string): Promise<unknown> {
    const res = await f(`${base}${path}`, {
      headers: opts.apiKey ? { "x-apikey": opts.apiKey, accept: "application/json" } : { accept: "application/json" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`rail source ${res.status} for ${path}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  return {
    async departures(from, to, offsetMin, windowMin) {
      const off = clamp(offsetMin, -120, 119);
      const win = clamp(windowMin, 1, 120);
      const body = (await get(`/staffdepartures/${from}/to/${to}/50?timeOffset=${off}&timeWindow=${win}`)) as
        | { trainServices?: BoardService[] | null }
        | null;
      return (body?.trainServices ?? []).map((s) => ({
        rid: s.rid,
        std: s.std,
        etd: s.etd,
        atd: s.atd,
        sta: s.sta,
        ata: s.ata,
        isCancelled: Boolean(s.isCancelled),
        operatorCode: s.operatorCode,
        platform: s.platform ?? null,
      }));
    },
    async service(rid) {
      if (!/^\d{15}$/.test(rid)) throw new Error(`bad rid ${rid}`);
      const body = (await get(`/service/${rid}`)) as ServiceDetails | null;
      if (!body || !Array.isArray(body.locations) || body.locations.length === 0) return null;
      return body;
    },
  };
}
