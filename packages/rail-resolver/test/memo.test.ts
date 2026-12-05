import { describe, expect, it } from "vitest";
import { parsePoolMemo } from "../src/memo.js";

describe("pool memo", () => {
  it("reads a pool result back from its on-chain memo", () => {
    expect(parsePoolMemo("[96] DelayPool pool WHI 15:27>VIC r202612058086187: in 50.00 out 48.62 net -1.38")).toEqual({
      from: "WHI", std: "15:27", to: "VIC", rid: "202612058086187", deposited: 50, returned: 48.62, net: -1.38,
    });
  });
  it("ignores settlement memos and other text", () => {
    expect(parsePoolMemo("DelayPool WHI>VIC rid 202612058086165: due 13:51:00 arrived 14:08:14 (+17m14s), threshold 5m: YES")).toBeNull();
    expect(parsePoolMemo("hello")).toBeNull();
  });
});
