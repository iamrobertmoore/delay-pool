import { describe, expect, it } from "vitest";
import type { AuthorityLog, TrainMarket } from "@delay-pool/rail-resolver";
import { countsOf } from "./counts";

const memo = (from: string, to: string, rid: string, verdict: string) => ({
  signature: "s",
  at: null,
  memo: `DelayPool ${from}>${to} rid ${rid}: due 16:51:00 arrived 17:04:35 (+13m35s), threshold 5m: ${verdict}. Source: National Rail Darwin`,
});
const pool = (from: string, to: string, rid: string, net: number) => ({ from, to, std: "16:20", rid, deposited: 150, returned: 150 + net, net, signature: "p", at: null });

describe("countsOf", () => {
  it("counts every settled train and payout from the memos, not just register markets", () => {
    const log = {
      markets: [],
      settlements: new Map([
        ["WHI>VIC 202612058086187", memo("WHI", "VIC", "202612058086187", "YES")],
        ["STP>WHI 202612058085158", memo("STP", "WHI", "202612058085158", "YES")],
        ["WHI>VIC 202612068086180", memo("WHI", "VIC", "202612068086180", "YES")],
        ["WHI>VIC 202612078086001", memo("WHI", "VIC", "202612078086001", "YES")],
        ["STP>WHI 202612078085170", memo("STP", "WHI", "202612078085170", "NO")],
      ]),
      pools: [
        pool("WHI", "VIC", "202612058086187", -6.71),
        pool("STP", "WHI", "202612058085158", -44.18),
        pool("WHI", "VIC", "202612068086180", -14.03),
        pool("WHI", "VIC", "202612078086001", 0), // late, but nobody held cover
        pool("STP", "WHI", "202612078085170", 0), // opened twice by a race: one train
        pool("STP", "WHI", "202612078085170", 0),
      ],
    } as unknown as AuthorityLog;
    const open = [{ account: { resolved: false } }] as unknown as TrainMarket[];
    expect(countsOf(open, log)).toEqual({ markets: 6, settled: 5, late: 4, paid: 3 });
  });
});
