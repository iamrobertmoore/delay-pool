// Minimal clients for National Rail Darwin data (the staff web service, LDBSVWS).
// rdmSource reads it straight from the Rail Data Marketplace; huxleySource reads the
// same JSON through a Huxley 2 style relay. Both return Darwin's own field names, so
// the settlement rule never knows which one answered. railFromEnv puts the
// marketplace first and the relay behind it.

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
      return mapBoard(await get(`/staffdepartures/${from}/to/${to}/50?timeOffset=${off}&timeWindow=${win}`));
    },
    async service(rid) {
      checkRid(rid);
      return mapService(await get(`/service/${rid}`));
    },
  };
}

function checkRid(rid: string) {
  if (!/^\d{15}$/.test(rid)) throw new Error(`bad rid ${rid}`);
}

function checkCrs(crs: string) {
  if (!/^[A-Z]{3}$/.test(crs)) throw new Error(`bad crs ${crs}`);
}

function mapBoard(body: unknown): BoardService[] {
  const list = (body as { trainServices?: BoardService[] | null } | null)?.trainServices ?? [];
  return list.map((s) => ({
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
}

function mapService(body: unknown): ServiceDetails | null {
  const b = body as ServiceDetails | null;
  if (!b || !Array.isArray(b.locations) || b.locations.length === 0) return null;
  return b;
}

/** Darwin's request time, UK local, as yyyyMMddTHHmmss. */
export function darwinTime(at = Date.now()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(at))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
}

export interface RdmOptions {
  /** Base URL of the "Live Departure Board - Staff Version" product, up to and including /LDBSVWS/api/20220120. */
  boardUrl: string;
  boardKey: string;
  /** Base URL that serves GetServiceDetailsByRID; defaults to boardUrl. */
  serviceUrl?: string;
  serviceKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
}

/** Darwin's staff web service straight from the Rail Data Marketplace (consumer key in `x-apikey`). */
export function rdmSource(opts: RdmOptions): RailSource {
  const f = opts.fetchImpl ?? fetch;
  const now = opts.now ?? Date.now;
  async function get(base: string, key: string, path: string): Promise<unknown> {
    const res = await f(`${base.replace(/\/$/, "")}${path}`, {
      headers: { "x-apikey": key, accept: "application/json" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`rdm ${res.status} for ${path.split("?")[0]}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  return {
    async departures(from, to, offsetMin, windowMin) {
      checkCrs(from);
      checkCrs(to);
      const off = clamp(offsetMin, -120, 119);
      const win = clamp(windowMin, 1, 120);
      const q = `numRows=50&filterCRS=${to}&filterType=to&timeOffset=${off}&timeWindow=${win}`;
      return mapBoard(await get(opts.boardUrl, opts.boardKey, `/GetDepartureBoardByCRS/${from}/${darwinTime(now())}?${q}`));
    },
    async service(rid) {
      checkRid(rid);
      const body = await get(opts.serviceUrl ?? opts.boardUrl, opts.serviceKey ?? opts.boardKey, `/GetServiceDetailsByRID/${rid}`);
      return mapService(body);
    },
  };
}

/**
 * Ask `primary` first; if it throws, ask `backup`. A service the primary cannot find is
 * also asked of the backup, since both read the same Darwin feed.
 */
export function failoverSource(primary: RailSource, backup: RailSource, onFail?: (e: unknown) => void): RailSource {
  return {
    async departures(from, to, offsetMin, windowMin) {
      try {
        return await primary.departures(from, to, offsetMin, windowMin);
      } catch (e) {
        onFail?.(e);
        return backup.departures(from, to, offsetMin, windowMin);
      }
    },
    async service(rid) {
      try {
        const s = await primary.service(rid);
        if (s) return s;
      } catch (e) {
        if (String(e).includes("bad rid")) throw e;
        onFail?.(e);
      }
      return backup.service(rid);
    },
  };
}

export const DEFAULT_RELAY = "https://national-rail-api.davwheat.dev";

/**
 * The job's rail source from environment variables: the Rail Data Marketplace
 * (RDM_BOARD_URL, RDM_BOARD_KEY, optional RDM_SERVICE_URL, RDM_SERVICE_KEY) first when
 * set, then the relay (RAIL_BASE_URL, RAIL_API_KEY).
 */
export function railFromEnv(env: Record<string, string | undefined> = process.env): RailSource {
  const relay = huxleySource({ baseUrl: env.RAIL_BASE_URL || DEFAULT_RELAY, apiKey: env.RAIL_API_KEY || undefined });
  if (!env.RDM_BOARD_URL || !env.RDM_BOARD_KEY) return relay;
  const rdm = rdmSource({
    boardUrl: env.RDM_BOARD_URL,
    boardKey: env.RDM_BOARD_KEY,
    serviceUrl: env.RDM_SERVICE_URL || undefined,
    serviceKey: env.RDM_SERVICE_KEY || undefined,
  });
  return failoverSource(rdm, relay, (e) => console.warn(`rail: marketplace failed, using relay: ${String(e).slice(0, 200)}`));
}
