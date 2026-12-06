import { describe, expect, it } from "vitest";
import { lateRecords, seedPriceBps } from "../src/policy.js";

const memo = (from: string, to: string, side: "YES" | "NO") =>
  `DelayPool ${from}>${to} rid 202612058012345: due 08:40:00 arrived 08:48:30 (+8m30s), threshold 5m: ${side}. Source: National Rail Darwin`;

describe("opening price from the late record", () => {
  it("counts late trains per direction from settlement memos", () => {
    const r = lateRecords([
      { memo: memo("WHI", "VIC", "YES") },
      { memo: memo("WHI", "STP", "NO") },
      { memo: memo("VIC", "WHI", "YES") },
      { memo: "DelayPool VIC>WHI rid 202612058012346: cancelled at 17:02: YES. Source: National Rail Darwin" },
      { memo: "DelayPool market abc WHI>VIC" },
    ]);
    expect(r.up).toEqual({ late: 1, n: 2 });
    expect(r.down).toEqual({ late: 2, n: 2 });
  });

  it("opens at the prior with no history and moves towards the observed rate", () => {
    expect(seedPriceBps({ late: 0, n: 0 })).toBe(3000);
    expect(seedPriceBps({ late: 6, n: 14 })).toBe(3750);
    expect(seedPriceBps({ late: 0, n: 100 })).toBe(1500);
    expect(seedPriceBps({ late: 100, n: 100 })).toBe(6000);
  });
});
