import { Pool, type PoolClient } from "pg";
import { pgConfig } from "./db-url";

/**
 * The v2 database connection (schema "vm"). Uses VM_DATABASE_URL, else DATABASE_URL.
 * A small pool per server instance: on Vercel each instance serves many requests, and the
 * Supabase pooler multiplexes connections behind it. Statements never use named prepared
 * statements, so the transaction pooler works.
 */

declare global {
  var __vmPool: Pool | undefined;
}

export function databaseUrl() {
  return process.env.VM_DATABASE_URL || process.env.DATABASE_URL || "";
}

/**
 * The connection the live stream LISTENs on, which a transaction pooler (Supabase port 6543) can't
 * hold: VM_DATABASE_DIRECT_URL, else DIRECT_URL when v2 shares the main database (as the build's
 * database updates do, scripts/vercel-build.mjs), else the v2 URL.
 */
export function listenUrl() {
  const own = process.env.VM_DATABASE_URL?.trim();
  return process.env.VM_DATABASE_DIRECT_URL?.trim() || own || process.env.DIRECT_URL?.trim() || databaseUrl();
}

export function pool(): Pool {
  if (!globalThis.__vmPool) {
    const url = databaseUrl();
    if (!url) throw new Error("VM_DATABASE_URL (or DATABASE_URL) is not set.");
    globalThis.__vmPool = new Pool({
      ...pgConfig(url),
      max: Number(process.env.VM_DB_POOL_MAX ?? 5),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
      // Keep every statement short; a stuck one must not hold up the change feed.
      options: "-c statement_timeout=5000 -c idle_in_transaction_session_timeout=10000"
    });
  }
  return globalThis.__vmPool;
}

export type Db = Pick<PoolClient, "query">;

/** Runs `work` in one transaction; rolls back on any error. */
export async function tx<T>(work: (db: PoolClient) => Promise<T>, isolation: "READ COMMITTED" | "REPEATABLE READ" = "READ COMMITTED"): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query(`BEGIN ISOLATION LEVEL ${isolation}`);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function query<T = Record<string, unknown>>(text: string, values: unknown[] = []) {
  const result = await pool().query(text, values);
  return result.rows as T[];
}
