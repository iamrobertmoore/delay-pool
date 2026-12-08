import { describe, expect, it } from "vitest";
import deps from "./fixtures/departures-whi-to-vic.json";
import { encodeMarketName, parseMarketName, runDate } from "../src/market-name.js";
import { decide } from "../src/outcome.js";
import { darwinTime, failoverSource, followDivides, huxleySource, railFromEnv, rdmSource, type RailSource } from "../src/darwin.js";
import { londonToUnix } from "../src/time.js";

describe("market name", () => {
  const spec = { from: "WHI", to: "VIC", std: "07:42", thresholdMin: 5, rid: "202612078012345" };

  it("round-trips and fits the 64-byte limit", () => {
    const name = encodeMarketName(spec);
    expect(name).toBe("WHI 07:42>VIC late 5m+ r202612078012345");
    expect(name.length).toBeLessThanOrEqual(64);
    expect(parseMarketName(name)).toEqual(spec);
    expect(runDate(spec.rid)).toBe("2026-12-07");
  });

  it("ignores other people's markets", () => {
    expect(parseMarketName("Will SOL close above $300?")).toBeNull();
    expect(parseMarketName("WHI 07:42>VIC late 5m+ r123")).toBeNull();
  });

  it("rejects specs it cannot encode", () => {
    expect(() => encodeMarketName({ ...spec, from: "Whitstable" })).toThrow();
  });
});

describe("londonToUnix", () => {
  it("reads winter times as UTC", () => {
    expect(londonToUnix("2026-12-05T14:08:14")).toBe(Date.UTC(2026, 11, 5, 14, 8, 14) / 1000);
  });
  it("reads summer times as UTC+1", () => {
    expect(londonToUnix("2026-07-01T08:00:00")).toBe(Date.UTC(2026, 6, 1, 7, 0, 0) / 1000);
  });
});

describe("huxleySource", () => {
  const fakeFetch = (routes: Record<string, unknown>, seen: string[] = []) =>
    (async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      seen.push(u + " " + JSON.stringify(init?.headers ?? {}));
      const hit = Object.entries(routes).find(([k]) => u.includes(k));
      if (!hit) return new Response("", { status: 404 });
      return new Response(JSON.stringify(hit[1]), { status: 200 });
    }) as typeof fetch;

  it("maps a departures board and clamps the window", async () => {
    const seen: string[] = [];
    const src = huxleySource({ baseUrl: "https://x.test/", apiKey: "k", fetchImpl: fakeFetch({ "/staffdepartures/WHI/to/VIC": deps }, seen) });
    const list = await src.departures("WHI", "VIC", 500, 999);
    expect(list.length).toBe(2);
    expect(list[0]).toMatchObject({ rid: "202612058086187", std: "2026-12-05T15:27:00", isCancelled: false, operatorCode: "SE" });
    expect(seen[0]).toContain("timeOffset=119&timeWindow=120");
    expect(seen[0]).toContain('"x-apikey":"k"');
  });

  it("returns null for an unknown service and rejects malformed RIDs", async () => {
    const src = huxleySource({ baseUrl: "https://x.test", fetchImpl: fakeFetch({}) });
    expect(await src.service("202612058086999")).toBeNull();
    await expect(src.service("../../etc")).rejects.toThrow();
  });
});

describe("rdmSource", () => {
  const board = { trainServices: [{ rid: "202612078086164", std: "2026-12-07T12:27:00", isCancelled: false, operatorCode: "SE" }] };
  const fake = (routes: Record<string, unknown>, seen: string[]) =>
    (async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      seen.push(u + " " + JSON.stringify(init?.headers ?? {}));
      const hit = Object.entries(routes).find(([k]) => u.includes(k));
      return hit ? new Response(JSON.stringify(hit[1]), { status: 200 }) : new Response("", { status: 404 });
    }) as typeof fetch;

  it("asks the marketplace for a filtered staff board at UK local time", async () => {
    const seen: string[] = [];
    const src = rdmSource({
      boardUrl: "https://api.test/ldb/LDBSVWS/api/20220120/",
      boardKey: "bk",
      fetchImpl: fake({ "/GetDepartureBoardByCRS/WHI/": board }, seen),
      now: () => Date.UTC(2026, 11, 7, 12, 5, 9),
    });
    const list = await src.departures("WHI", "VIC", 0, 120);
    expect(list[0]).toMatchObject({ rid: "202612078086164", std: "2026-12-07T12:27:00" });
    expect(seen[0]).toContain("/LDBSVWS/api/20220120/GetDepartureBoardByCRS/WHI/20261207T120509?");
    expect(seen[0]).toContain("filterCRS=VIC&filterType=to&timeOffset=0&timeWindow=120");
    expect(seen[0]).toContain('"x-apikey":"bk"');
  });

  it("looks further ahead by moving the board time, since the staff board ignores timeOffset", async () => {
    const seen: string[] = [];
    const src = rdmSource({
      boardUrl: "https://api.test/ldb/LDBSVWS/api/20220120/",
      boardKey: "bk",
      fetchImpl: fake({ "/GetDepartureBoardByCRS/VIC/": board }, seen),
      now: () => Date.UTC(2026, 11, 8, 13, 5, 0),
    });
    await src.departures("VIC", "WHI", 119, 120);
    expect(seen[0]).toContain("/GetDepartureBoardByCRS/VIC/20261208T150400?");
    expect(seen[0]).toContain("timeOffset=0&timeWindow=120");
  });

  it("finds a run on the detailed board at its departure time and keeps the leg", async () => {
    const seen: string[] = [];
    // Shape of the marketplace's reply for the 09:18 Whitstable to Victoria on 7 Dec 2026.
    const detailed = {
      trainServices: [
        { rid: "202612078086999", std: "2026-12-07T09:20:00", isCancelled: false, subsequentLocations: [] },
        {
          rid: "202612078086142",
          std: "2026-12-07T09:18:00",
          atd: "2026-12-07T09:20:36",
          sta: "2026-12-07T09:17:00",
          ata: null,
          isCancelled: false,
          operatorCode: "SE",
          subsequentLocations: [
            { crs: "FAV", tiploc: "FAVRSHM", sta: "2026-12-07T09:26:00", ata: "2026-12-07T09:28:00", isCancelled: false },
            { crs: "VIC", tiploc: "VICTRIE", sta: "2026-12-07T10:51:00", eta: null, ata: "2026-12-07T10:53:20", isCancelled: false },
          ],
        },
      ],
    };
    const src = rdmSource({ boardUrl: "https://api.test/ldb", boardKey: "bk", fetchImpl: fake({ "/GetDepBoardWithDetails/WHI/20261207T091300?": detailed }, seen) });
    const svc = await src.service("202612078086142", { from: "WHI", to: "VIC", std: "09:18" });
    expect(seen[0]).toContain("filterCRS=VIC&filterType=to&timeOffset=0&timeWindow=30");
    expect(svc?.locations.map((l) => l.crs)).toEqual(["WHI", "FAV", "VIC"]);
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, svc!, 0)).toMatchObject({ kind: "on_time", delaySec: 140 });
    expect(await src.service("202612078086777", { from: "WHI", to: "VIC", std: "09:18" })).toBeNull();
    await expect(src.service("202612078086142")).rejects.toThrow("stations");
    await expect(src.departures("whi", "VIC", 0, 60)).rejects.toThrow();
  });

  it("formats summer times as BST", () => {
    expect(darwinTime(Date.UTC(2026, 6, 1, 7, 30, 0))).toBe("20260701T083000");
  });
});

describe("failoverSource", () => {
  const svc = { rid: "202612078086164", locations: [{ crs: "WHI" }] } as never;
  const make = (over: Partial<RailSource>): RailSource => ({
    departures: async () => [],
    service: async () => null,
    ...over,
  });

  it("falls back to the relay when the marketplace fails or cannot find the service", async () => {
    const fails: unknown[] = [];
    const down = make({ departures: async () => { throw new Error("rdm 503"); }, service: async () => { throw new Error("rdm 503"); } });
    const relay = make({ departures: async () => [{ rid: "r" } as never], service: async () => svc });
    const src = failoverSource(down, relay, (e) => fails.push(e));
    expect((await src.departures("WHI", "VIC", 0, 60)).length).toBe(1);
    expect(await src.service("202612078086164", { from: "WHI", to: "VIC", std: "12:27" })).toBe(svc);
    expect(fails.length).toBe(2);
    expect(await failoverSource(make({}), relay).service("202612078086164")).toBe(svc);
  });

  it("does not hide a malformed run ID behind the backup", async () => {
    const src = failoverSource(rdmSource({ boardUrl: "https://x.test", boardKey: "k" }), make({ service: async () => svc }));
    await expect(src.service("../../etc")).rejects.toThrow("bad rid");
  });

  it("uses the relay alone until marketplace keys are set", () => {
    expect(railFromEnv({})).toBeTruthy();
    expect(railFromEnv({ RDM_BOARD_URL: "https://x.test", RDM_BOARD_KEY: "k" })).toBeTruthy();
  });
});

describe("followDivides", () => {
  // The 16:10 Victoria to Ramsgate on 7 Dec 2026 divides at Faversham; Whitstable is on run 8086314.
  const main = {
    rid: "202612078086311",
    locations: [
      { crs: "VIC", tiploc: "VICTRIE", sta: null, eta: null, ata: null, std: "2026-12-07T16:10:00", etd: null, atd: null, isCancelled: false },
      {
        crs: "FAV", tiploc: "FAVRSHM", sta: "2026-12-07T17:25:00", eta: null, ata: null, std: "2026-12-07T17:31:00", etd: null, atd: null, isCancelled: false,
        associations: [{ category: "divide", rid: "202612078086314" }],
      },
      { crs: "DVP", tiploc: "DOVERP", sta: "2026-12-07T18:05:00", eta: null, ata: null, std: null, etd: null, atd: null, isCancelled: false },
    ],
  };
  const part = {
    rid: "202612078086314",
    locations: [
      { crs: "FAV", tiploc: "", sta: null, eta: null, ata: null, std: "2026-12-07T17:33:00", etd: null, atd: null, isCancelled: false },
      { crs: "WHI", tiploc: "WHITSTB", sta: "2026-12-07T17:41:00", eta: null, ata: "2026-12-07T17:47:30", std: null, etd: null, atd: null, isCancelled: false },
    ],
  };
  const hints: unknown[] = [];
  const src = followDivides({
    departures: async () => [],
    service: async (rid, hint) => {
      hints.push(hint);
      return (rid === main.rid ? main : rid === part.rid ? part : null) as never;
    },
  });

  it("joins the detached half so the leg reaches Whitstable", async () => {
    const svc = await src.service(main.rid, { from: "VIC", to: "WHI", std: "16:10" });
    expect(svc!.locations.map((l) => l.crs)).toEqual(["VIC", "FAV", "WHI"]);
    expect(hints[1]).toEqual({ from: "FAV", to: "WHI", std: "17:31" });
    expect(decide({ from: "VIC", to: "WHI", thresholdMin: 5 }, svc!, 0)).toMatchObject({ kind: "late", delaySec: 390 });
  });

  it("leaves a train that already calls at the destination alone, and accepts the numeric enum", async () => {
    expect((await src.service(main.rid, { from: "VIC", to: "DVP", std: "16:10" }))!.locations.length).toBe(3);
    const numeric = followDivides({
      departures: async () => [],
      service: async (rid) => (rid === main.rid ? { ...main, locations: main.locations.map((l) => ("associations" in l ? { ...l, associations: [{ category: 1, rid: part.rid }] } : l)) } : part) as never,
    });
    expect((await numeric.service(main.rid, { from: "VIC", to: "WHI", std: "16:10" }))!.locations.map((l) => l.crs)).toEqual(["VIC", "FAV", "WHI"]);
  });
});
