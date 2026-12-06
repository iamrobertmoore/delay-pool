// Public devnet RPCs rate-limit shared cloud IPs, so one endpoint is not enough for a
// site that has to stay up through judging. This fetch sends each JSON-RPC request to
// the endpoint that last worked and moves to the next one on a 429, a 5xx or a network
// error. Give it to `new Connection(primary, { fetch, disableRetryOnRateLimit: true })`.

export const DEFAULT_DEVNET_RPCS = ["https://api.devnet.solana.com", "https://solana-devnet.api.onfinality.io/public"];

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export function failoverFetch(endpoints: string[], base: Fetch = (i, o) => fetch(i, o)) {
  if (!endpoints.length) throw new Error("no RPC endpoints");
  let good = 0;
  const f = async (_input: unknown, init?: RequestInit): Promise<Response> => {
    let last: Response | Error = new Error("no RPC endpoint answered");
    for (let k = 0; k < endpoints.length; k++) {
      const i = (good + k) % endpoints.length;
      try {
        const res = await base(endpoints[i]!, init);
        if (res.status !== 429 && res.status < 500) {
          good = i;
          return res;
        }
        last = res;
      } catch (e) {
        last = e as Error;
      }
    }
    if (last instanceof Error) throw last;
    return last;
  };
  return Object.assign(f, { current: () => endpoints[good]! });
}

/** Endpoints from a comma-separated env value, or the defaults. */
export function rpcEndpoints(env?: string): string[] {
  const list = (env ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.length ? list : DEFAULT_DEVNET_RPCS;
}
