import { query } from "@/server/db";
import { live } from "@/server/live";
import { flushIssueCounts } from "./issues";

/**
 * Light request metrics. Each server instance counts requests, errors and time per minute in
 * memory and writes them as one batched upsert about every 30 seconds (vm.metric), with how many
 * live streams it holds (vm.instance). So measuring costs a handful of writes a minute, not one per
 * request. If the tables are missing (migration 0009 not applied yet), nothing breaks.
 */

type Cell = { count: number; errors: number; total: number; max: number };

const cells = new Map<string, Cell>();
let lastFlush = Date.now();
let flushing: Promise<void> | null = null;

export const INSTANCE = `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Counts one thing that happened: a request, a job, a client's confirm time. */
export function track(name: string, ms = 0, error = false) {
  const bucket = Math.floor(Date.now() / 60_000) * 60_000;
  const key = `${bucket}|${name.slice(0, 80)}`;
  let cell = cells.get(key);
  if (!cell) {
    // A runaway set of names (a bug, an attack) never grows memory without end.
    if (cells.size >= 2_000) return;
    cell = { count: 0, errors: 0, total: 0, max: 0 };
    cells.set(key, cell);
  }
  const t = Math.max(0, Math.round(ms));
  cell.count += 1;
  if (error) cell.errors += 1;
  cell.total += t;
  cell.max = Math.max(cell.max, t);
}

/** True when it is time to write what was counted. */
export function flushDue() {
  return Date.now() - lastFlush > 30_000;
}

export function flushMetrics(): Promise<void> {
  if (flushing) return flushing;
  lastFlush = Date.now();
  const entries = [...cells.entries()];
  cells.clear();
  flushing = (async () => {
    try {
      if (entries.length) {
        const rows = entries.map(([key, cell]) => {
          const bar = key.indexOf("|");
          return { bucket: Number(key.slice(0, bar)), name: key.slice(bar + 1), ...cell };
        });
        await query(
          `INSERT INTO vm.metric (bucket, name, count, errors, total_ms, max_ms)
           SELECT to_timestamp(b / 1000.0), n, c, e, t, m
             FROM unnest($1::bigint[], $2::text[], $3::bigint[], $4::bigint[], $5::bigint[], $6::int[]) AS x(b, n, c, e, t, m)
           ON CONFLICT (bucket, name) DO UPDATE SET
             count = vm.metric.count + EXCLUDED.count,
             errors = vm.metric.errors + EXCLUDED.errors,
             total_ms = vm.metric.total_ms + EXCLUDED.total_ms,
             max_ms = GREATEST(vm.metric.max_ms, EXCLUDED.max_ms)`,
          [rows.map((r) => r.bucket), rows.map((r) => r.name), rows.map((r) => r.count), rows.map((r) => r.errors), rows.map((r) => r.total), rows.map((r) => Math.min(r.max, 2_147_483_647))]
        );
      }
      await query("INSERT INTO vm.instance (id, streams, seen_at) VALUES ($1, $2, now()) ON CONFLICT (id) DO UPDATE SET streams = EXCLUDED.streams, seen_at = now()", [INSTANCE, live().open]);
      await flushIssueCounts();
    } catch {
      // Measuring never breaks the app.
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/** A metric name for an API path: ids and codes become ":id", so routes group together. */
export function routeName(method: string, pathname: string) {
  const path = pathname
    .replace(/^\/api\//, "")
    .split("/")
    .map((part) => (/^(m_)?[0-9a-f-]{8,}$/i.test(part) || /\d{3,}/.test(part) || /^[a-z]_[A-Za-z0-9_]+$/.test(part) ? ":id" : part))
    .join(".");
  return `api.${path}${method === "GET" ? "" : `.${method.toLowerCase()}`}`;
}
