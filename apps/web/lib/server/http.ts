import "server-only";
import { PublicKey } from "@solana/web3.js";
import { NextResponse } from "next/server";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export function pubkey(v: unknown): PublicKey {
  if (typeof v !== "string" || v.length < 32 || v.length > 44) throw new HttpError(400, "bad wallet address");
  try {
    return new PublicKey(v);
  } catch {
    throw new HttpError(400, "bad wallet address");
  }
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function handle<T extends unknown[]>(fn: (...a: T) => Promise<Response>) {
  return async (...a: T): Promise<Response> => {
    try {
      return await fn(...a);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const message = String((e as Error)?.message ?? e).slice(0, 400);
      if (status >= 500) console.error(message);
      return json({ error: message }, status);
    }
  };
}

/** A small in-memory limiter: enough to stop a loop, not a determined attacker (devnet only). */
const hits = new Map<string, number[]>();
export function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) throw new HttpError(429, "too many requests, try again shortly");
  list.push(now);
  hits.set(key, list);
}
