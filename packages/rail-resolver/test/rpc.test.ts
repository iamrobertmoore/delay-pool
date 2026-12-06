import { describe, expect, it } from "vitest";
import { failoverFetch, rpcEndpoints, DEFAULT_DEVNET_RPCS } from "../src/rpc.js";

const answer = (status: number) => new Response("{}", { status });

describe("failover fetch", () => {
  it("moves to the next endpoint on a rate limit and stays there", async () => {
    const calls: string[] = [];
    const f = failoverFetch(["a", "b"], async (u) => (calls.push(u), answer(u === "a" ? 429 : 200)));
    expect((await f("ignored")).status).toBe(200);
    expect((await f("ignored")).status).toBe(200);
    expect(calls).toEqual(["a", "b", "b"]);
    expect(f.current()).toBe("b");
  });
  it("skips endpoints that throw or fail with 5xx", async () => {
    const f = failoverFetch(["a", "b", "c"], async (u) => {
      if (u === "a") throw new Error("down");
      return answer(u === "b" ? 503 : 200);
    });
    expect((await f("x")).status).toBe(200);
    expect(f.current()).toBe("c");
  });
  it("returns the last answer when every endpoint is limited", async () => {
    const f = failoverFetch(["a", "b"], async () => answer(429));
    expect((await f("x")).status).toBe(429);
  });
  it("reads endpoints from a comma-separated value", () => {
    expect(rpcEndpoints(" x, y ,")).toEqual(["x", "y"]);
    expect(rpcEndpoints(undefined)).toEqual(DEFAULT_DEVNET_RPCS);
  });
});
