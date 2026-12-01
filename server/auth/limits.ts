import { query } from "@/server/db";
import { HttpError } from "@/server/http";

/**
 * Counts failed attempts per key in Postgres, so limits hold across server instances.
 * `limit` failures within `windowMinutes` lock the key until the oldest one ages out.
 */
export async function checkAttempts(key: string, limit: number, windowMinutes: number) {
  const [row] = await query<{ n: number; oldest: Date | null }>(
    "SELECT count(*)::int AS n, min(at) AS oldest FROM vm.attempt WHERE key = $1 AND at > now() - make_interval(mins => $2)",
    [key, windowMinutes]
  );
  if (row && row.n >= limit) {
    const wait = row.oldest ? Math.max(1, Math.ceil((row.oldest.getTime() + windowMinutes * 60_000 - Date.now()) / 60_000)) : windowMinutes;
    throw new HttpError(429, `Too many tries. Wait ${wait} minute${wait === 1 ? "" : "s"} and try again.`, { retryInMinutes: wait });
  }
}

export async function failAttempt(...keys: string[]) {
  for (const key of keys) await query("INSERT INTO vm.attempt (key) VALUES ($1)", [key]);
}

export async function clearAttempts(...keys: string[]) {
  await query("DELETE FROM vm.attempt WHERE key = ANY($1::text[])", [keys]);
}
