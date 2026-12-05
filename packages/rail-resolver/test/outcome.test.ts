import { describe, expect, it } from "vitest";
import late17 from "./fixtures/service-late-17m.json";
import { decide, evidence, REVIEW_AFTER_SEC } from "../src/outcome.js";
import type { ServiceDetails } from "../src/darwin.js";
import { londonToUnix } from "../src/time.js";

const svc = late17 as unknown as ServiceDetails;
const NOW = londonToUnix("2026-12-05T15:00:00");
const clone = (): ServiceDetails => JSON.parse(JSON.stringify(svc));
const stop = (s: ServiceDetails, crs: string) => s.locations.find((l) => l.crs === crs)!;

describe("decide (real Darwin record: 12:27 Whitstable to Victoria, 5 Dec 2026)", () => {
  it("settles YES at a 5 minute threshold: due 13:51:00, arrived 14:08:14", () => {
    const o = decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, svc, NOW);
    expect(o).toMatchObject({ kind: "late", side: "yes", delaySec: 17 * 60 + 14 });
  });

  it("settles NO when the threshold is above the delay", () => {
    const o = decide({ from: "WHI", to: "VIC", thresholdMin: 20 }, svc, NOW);
    expect(o).toMatchObject({ kind: "on_time", side: "no", delaySec: 1034 });
  });

  it("counts exactly the threshold as late", () => {
    const s = clone();
    stop(s, "VIC").ata = "2026-12-05T13:56:00";
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, s, NOW).kind).toBe("late");
    stop(s, "VIC").ata = "2026-12-05T13:55:59";
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, s, NOW).kind).toBe("on_time");
  });

  it("treats an early arrival as on time", () => {
    const s = clone();
    stop(s, "VIC").ata = "2026-12-05T13:49:30";
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, s, NOW)).toMatchObject({ kind: "on_time", delaySec: -90 });
  });

  it("settles YES when any stop on the leg is cancelled", () => {
    const s = clone();
    stop(s, "BMS").isCancelled = true;
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, s, NOW)).toMatchObject({ kind: "cancelled", side: "yes", at: "BMS" });
  });

  it("ignores cancellations before the passenger's origin", () => {
    const s = clone();
    stop(s, "MAR").isCancelled = true;
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, s, NOW).kind).toBe("late");
  });

  it("waits while the train has not arrived, then asks for review", () => {
    const s = clone();
    stop(s, "VIC").ata = "0001-01-01T00:00:00";
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, s, NOW).kind).toBe("pending");
    const later = londonToUnix("2026-12-05T13:51:00") + REVIEW_AFTER_SEC + 1;
    expect(decide({ from: "WHI", to: "VIC", thresholdMin: 5 }, s, later).kind).toBe("needs_review");
  });

  it("refuses a question the service cannot answer", () => {
    expect(decide({ from: "VIC", to: "WHI", thresholdMin: 5 }, svc, NOW).kind).toBe("needs_review");
    expect(decide({ from: "WHI", to: "STP", thresholdMin: 5 }, svc, NOW).kind).toBe("needs_review");
  });

  it("writes a one-line evidence memo that fits a transaction", () => {
    const q = { from: "WHI", to: "VIC", thresholdMin: 5 };
    const line = evidence(q, svc.rid, decide(q, svc, NOW));
    expect(line).toBe(
      "DelayPool WHI>VIC rid 202612058086165: due 13:51:00 arrived 14:08:14 (+17m14s), threshold 5m: YES. Source: National Rail Darwin",
    );
    expect(new TextEncoder().encode(line).length).toBeLessThan(400);
  });
});
