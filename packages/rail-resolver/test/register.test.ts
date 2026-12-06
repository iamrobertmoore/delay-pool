import { describe, expect, it } from "vitest";
import { readAuthorityLog, settlementKey, splitMemos } from "../src/pmamm.js";

const A = "BKA89SfosrTsUCggMx9RoNhFCqvUimUy8VcXX2bTbq2E";
const B = "7EXLhyS6LqM4mEQvfsEWKrWmvnVNoQ5foDwLcGNbHYc";
const settle = "DelayPool WHI>VIC rid 202612058086187: due 16:51:00 arrived 17:04:35 (+13m35s), threshold 5m: YES. Source: National Rail Darwin";
const pool = "DelayPool pool WHI 15:27>VIC r202612058086187: in 50.00 out 43.29 net -6.71";

describe("market register", () => {
  it("splits a memo field into its memos", () => {
    expect(splitMemos(`[60] ${pool}; [52] market ${A}`)).toEqual([pool, `market ${A}`]);
  });
  it("reads markets, settlements and pool results from the authority's signatures", () => {
    const log = readAuthorityLog([
      { signature: "s3", memo: `[60] ${pool}; [52] market ${A}`, err: null, blockTime: 3 },
      { signature: "s2", memo: `[130] ${settle}`, err: null, blockTime: 2 },
      { signature: "s1", memo: `[90] DelayPool market ${B} WHI 18:27>VIC late 5m+ r202612058086211`, err: null, blockTime: 1 },
      { signature: "s0", memo: `[90] DelayPool market ${A} WHI 15:27>VIC late 5m+ r202612058086187`, err: null, blockTime: 0 },
      { signature: "bad", memo: `[52] market ${"C".repeat(43)}`, err: { InstructionError: [] }, blockTime: 0 },
    ]);
    expect(log.markets).toEqual([A, B]);
    expect(log.settlements.get(settlementKey("WHI", "VIC", "202612058086187"))).toEqual({ signature: "s2", memo: settle, at: 2 });
    expect(log.pools).toHaveLength(1);
    expect(log.pools[0]!.net).toBe(-6.71);
  });
});
