import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import { marketIdFor, openMarkets, type TrainMarket } from "../src/pmamm.js";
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

  it("two runs racing for the same hour open one market, not two", async () => {
    // A fake chain: a market address can be created once.
    const created = new Set<string>();
    const pda = (id: number) => new PublicKey(Buffer.from(String(id).padStart(32, "0").slice(-32)));
    const live = {
      walletPubkey: () => PublicKey.default,
      marketPda: pda,
      ix: {
        initializeMarket: async ({ marketId }: { marketId: number }) => ({ marketId }),
        depositLiquidity: async () => ({}),
      },
      async sendIxs(ixs: { marketId?: number }[]) {
        await new Promise((r) => setTimeout(r, 5));
        const init = ixs.find((i) => i.marketId !== undefined);
        if (init) {
          const k = pda(init.marketId!).toBase58();
          if (created.has(k)) throw new Error("account already in use");
          created.add(k);
        }
        return "sig";
      },
      connection: { getAccountInfo: async (a: PublicKey) => (created.has(a.toBase58()) ? {} : null) },
    } as unknown as PmAmmClient;
    const opts = { ...base, dryRun: false, perHour: 1 };
    const [a, b] = await Promise.all([openMarkets(live, rail, [], opts), openMarkets(live, rail, [], opts)]);
    expect(created.size).toBe(3);
    expect([...a, ...b].filter((o) => o.skipped === "slot opened by another run")).toHaveLength(3);
  });
  it("derives the same market ID for the same slot, and a different one per slot and key", () => {
    const k = PublicKey.default;
    expect(marketIdFor(k, "2026-12-07 18 down|0|5")).toBe(marketIdFor(k, "2026-12-07 18 down|0|5"));
    expect(marketIdFor(k, "2026-12-07 18 down|0|5")).not.toBe(marketIdFor(k, "2026-12-07 18 down|1|5"));
    expect(marketIdFor(k, "x")).toBeLessThan(2 ** 48);
  });
});
