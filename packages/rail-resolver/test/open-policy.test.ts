import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import { openMarkets, type TrainMarket } from "../src/pmamm.js";
import type { BoardService, RailSource } from "../src/darwin.js";

const svc = (rid: string, std: string): BoardService => ({ rid, std, etd: null, atd: null, sta: null, ata: null, isCancelled: false, operatorCode: "SE" });
const day = "2026-12-06";
const rail: RailSource = {
  async departures(from) {
    return from === "WHI"
      ? [svc("202612068000001", `${day}T09:20:00`), svc("202612068000002", `${day}T09:40:00`), svc("202612068000003", `${day}T10:20:00`)]
      : [svc("202612068000004", `${day}T09:24:00`)];
  },
  async service() {
    return null;
  },
};
const client = { walletPubkey: () => PublicKey.default } as unknown as PmAmmClient;
const now = Date.parse(`${day}T07:00:00Z`) / 1000;
const base = { routes: [{ from: "WHI", to: "VIC" }, { from: "VIC", to: "WHI" }], thresholdMin: 5, liquidity: 50, seedBps: () => 2000, maxNew: 10, nowUnix: now, dryRun: true };

describe("opening policy", () => {
  it("opens one train per direction per departure hour, in departure order", async () => {
    const out = await openMarkets(client, rail, [], { ...base, perHour: 1 });
    expect(out.map((o) => `${o.spec.from} ${o.spec.std}`)).toEqual(["WHI 09:20", "VIC 09:24", "WHI 10:20"]);
  });
  it("counts markets already open in that hour", async () => {
    const existing = [{ spec: { from: "WHI", to: "STP", std: "09:05", thresholdMin: 5, rid: "202612068000009" } }] as unknown as TrainMarket[];
    const out = await openMarkets(client, rail, existing, { ...base, perHour: 1 });
    expect(out.map((o) => `${o.spec.from} ${o.spec.std}`)).toEqual(["VIC 09:24", "WHI 10:20"]);
  });
  it("opens every train when there is no hourly limit", async () => {
    expect(await openMarkets(client, rail, [], base)).toHaveLength(4);
  });
});
