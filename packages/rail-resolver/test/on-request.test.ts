import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import type { BoardService, RailSource } from "../src/darwin.js";
import { checkTrain, findTrain, forecastDelayMin } from "../src/on-request.js";
import { lateRecords, routeRecords, seedFor } from "../src/policy.js";
import { openMarkets, type TrainMarket } from "../src/pmamm.js";
import { londonToUnix } from "../src/time.js";

const day = "2026-12-08";
const svc = (rid: string, hm: string, extra: Partial<BoardService> = {}): BoardService => ({
  rid,
  std: `${day}T${hm}:00`,
  etd: null,
  atd: null,
  sta: null,
  ata: null,
  isCancelled: false,
  operatorCode: "SE",
  ...extra,
});
const now = londonToUnix(`${day}T10:00:00`);
const asked: string[] = [];
const rail: RailSource = {
  async departures(from, to, off) {
    asked.push(`${from}>${to}@${off}`);
    if (from !== "CBE" || to !== "FAV") return [];
    return off === 0
      ? [svc("202612088000001", "10:10"), svc("202612088000002", "10:40"), svc("202612088000003", "11:10", { etd: `${day}T11:14:00` })]
      : [svc("202612088000002", "10:40"), svc("202612088000004", "12:40", { isCancelled: true })];
  },
  async service() {
    return null;
  },
};

describe("trains opened on request", () => {
  it("accepts a direct train departing 20 minutes or more from now", async () => {
    const v = await findTrain(rail, { from: "CBE", to: "FAV", rid: "202612088000002" }, now);
    expect(v).toEqual({ ok: true, closesAt: londonToUnix(`${day}T10:40:00`), spec: { from: "CBE", to: "FAV", std: "10:40", thresholdMin: 5, rid: "202612088000002" } });
    expect(asked).toContain("CBE>FAV@119");
  });

  it("refuses trains that leave too soon, are forecast late, are cancelled or are not on the board", async () => {
    const reason = async (rid: string, from = "CBE", to = "FAV") => {
      const v = await findTrain(rail, { from, to, rid }, now);
      return v.ok ? "ok" : v.reason;
    };
    expect(await reason("202612088000001")).toMatch(/20 minutes before departure/);
    expect(await reason("202612088000003")).toMatch(/forecasts that train late/);
    expect(await reason("202612088000004")).toMatch(/cancelled/);
    expect(await reason("202612088000009")).toMatch(/not on the live board/);
    expect(await reason("202612088000002", "FAV", "CBE")).toMatch(/not on the live board/);
    expect(await reason("202612088000002", "cbe", "FAV")).toMatch(/Pick both stations/);
    expect(await reason("202612088000002", "CBE", "CBE")).toMatch(/two different/);
    expect(await reason("12345", "CBE", "FAV")).toMatch(/Unknown train/);
  });

  it("reads the departure forecast", () => {
    expect(forecastDelayMin(svc("1", "10:00"))).toBe(0);
    expect(forecastDelayMin(svc("1", "10:00", { etd: `${day}T10:01:00` }))).toBe(1);
    expect(forecastDelayMin(svc("1", "10:00", { etd: "Delayed" }))).toBe(Infinity);
    expect(checkTrain({ from: "CBE", to: "FAV", rid: "1" }, svc("1", "10:30", { etd: `${day}T10:31:00` }), now).ok).toBe(true);
    expect(checkTrain({ from: "CBE", to: "FAV", rid: "1" }, svc("1", "15:30"), now)).toEqual({ ok: false, reason: "Trains open up to four hours before they leave." });
  });
});

const memo = (from: string, to: string, side: "YES" | "NO") =>
  `DelayPool ${from}>${to} rid 202612058012345: due 08:40:00 arrived 08:48:30 (+8m30s), threshold 5m: ${side}. Source: National Rail Darwin`;

describe("late records per route", () => {
  const settled = [
    { memo: memo("WHI", "VIC", "YES") },
    { memo: memo("VIC", "WHI", "NO") },
    { memo: memo("CBE", "FAV", "YES") },
    { memo: memo("CBE", "FAV", "YES") },
    { memo: memo("FAV", "WHI", "YES") },
  ];
  it("keeps other routes out of the Whitstable directions", () => {
    expect(lateRecords(settled)).toEqual({ up: { late: 1, n: 1 }, down: { late: 0, n: 1 } });
    expect(routeRecords(settled)["CBE>FAV"]).toEqual({ late: 2, n: 2 });
    expect(routeRecords(settled)["FAV>WHI"]).toEqual({ late: 1, n: 1 });
  });
  it("opens a new route at the 30% prior and a known one from its own record", () => {
    expect(seedFor({ from: "LBG", to: "BTN" }, settled)).toBe(3000);
    expect(seedFor({ from: "CBE", to: "FAV" }, settled)).toBe(Math.round((5 / 12) * 10_000));
    expect(seedFor({ from: "WHI", to: "STP" }, settled)).toBe(Math.round((4 / 11) * 10_000));
  });
});

describe("the job's hourly slots", () => {
  it("are not used up by trains opened on request", async () => {
    const r: RailSource = { departures: async (from) => (from === "WHI" ? [svc("202612088000011", "11:20")] : []), service: async () => null };
    const existing = [{ spec: { from: "WHI", to: "FAV", std: "11:05", thresholdMin: 5, rid: "202612088000010" } }] as unknown as TrainMarket[];
    const client = { walletPubkey: () => PublicKey.default } as unknown as PmAmmClient;
    const out = await openMarkets(client, r, existing, { routes: [{ from: "WHI", to: "VIC" }], thresholdMin: 5, liquidity: 50, seedBps: () => 2000, maxNew: 10, perHour: 1, nowUnix: now, dryRun: true });
    expect(out.map((o) => o.spec.std)).toEqual(["11:20"]);
  });
});
