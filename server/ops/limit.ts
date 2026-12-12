import { clientIp, HttpError } from "@/server/http";
import { track } from "./metrics";

/**
 * Per-instance token buckets that stop a stuck device (a retry loop, a bug) or a script from
 * hammering the server. A device gets `perSecond` requests a second with bursts up to `burst`; one
 * network address gets ten times that, because many phones share an address on Indian mobile
 * networks.
 */

type Bucket = { tokens: number; at: number };
const buckets = new Map<string, Bucket>();
let swept = Date.now();

function take(key: string, perSecond: number, burst: number) {
  const now = Date.now();
  if (now - swept > 60_000 || buckets.size > 50_000) {
    swept = now;
    if (buckets.size > 50_000) buckets.clear();
    else for (const [k, b] of buckets) if (now - b.at > 120_000) buckets.delete(k);
  }
  const bucket = buckets.get(key) ?? { tokens: burst, at: now };
  bucket.tokens = Math.min(burst, bucket.tokens + ((now - bucket.at) / 1000) * perSecond);
  bucket.at = now;
  buckets.set(key, bucket);
  if (bucket.tokens < 1) return Math.max(1, Math.ceil((1 - bucket.tokens) / perSecond));
  bucket.tokens -= 1;
  return 0;
}

/** Throws a 429 with how many seconds to wait when this device or address is going too fast. */
export function limit(request: Request, name: string, perSecond: number, burst: number) {
  const device = (request.headers.get("x-vm-device") ?? new URL(request.url).searchParams.get("device") ?? "").slice(0, 40);
  const ip = clientIp(request);
  const wait = Math.max(device ? take(`${name}:d:${device}`, perSecond, burst) : 0, take(`${name}:ip:${ip}`, perSecond * 10, burst * 10));
  if (wait) {
    track(`limited.${name}`);
    throw new HttpError(429, "Too many requests from this device. It tries again in a moment.", { retryAfter: wait });
  }
}
