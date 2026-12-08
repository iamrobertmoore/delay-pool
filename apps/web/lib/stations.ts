// Every National Rail station Darwin can be asked about: CRS code -> name.
// From uk-railway-stations (David Wheatley, built on Trainline EU's stations data), ODbL 1.0.
import ALL from "./stations.json";
import { STATIONS } from "./types";

export const STATION_NAMES = ALL as Record<string, string>;

/** A station's name by CRS code; the code itself when unknown. */
export const stationName = (crs: string) => STATIONS[crs] ?? STATION_NAMES[crs] ?? crs;

export const isStation = (crs: unknown): crs is string => typeof crs === "string" && crs in STATION_NAMES;

const LIST = Object.entries(STATION_NAMES).map(([crs, name]) => ({ crs, name, key: fold(name) }));

function fold(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Stations matching what was typed: an exact CRS code first, then names starting with
 * it, then names with a word starting with it, then names containing it.
 */
export function searchStations(q: string, max = 6): { crs: string; name: string }[] {
  const t = fold(q);
  if (!t) return [];
  const code = q.trim().toUpperCase();
  const score = (s: (typeof LIST)[number]) =>
    s.crs === code ? 0 : s.key.startsWith(t) ? 1 : ` ${s.key}`.includes(` ${t}`) ? 2 : s.key.includes(t) ? 3 : 9;
  return LIST.map((s) => ({ s, n: score(s) }))
    .filter((x) => x.n < 9)
    .sort((a, b) => a.n - b.n || a.s.name.length - b.s.name.length || a.s.name.localeCompare(b.s.name))
    .slice(0, max)
    .map(({ s }) => ({ crs: s.crs, name: s.name }));
}
