import { describe, expect, it } from "vitest";
import deps from "./fixtures/departures-whi-to-vic.json";
import { encodeMarketName, parseMarketName, runDate } from "../src/market-name.js";
import { huxleySource } from "../src/darwin.js";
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
