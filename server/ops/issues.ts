import { createHash } from "node:crypto";
import { query } from "@/server/db";

/**
 * Problems people run into, from every side: the website and phone apps report what broke on
 * their screen (crashes, requests that fail, live updates that keep dropping, slow saves), and the
 * server reports its own failures (API errors, background jobs that gave up). The same problem
 * from many devices becomes one issue (vm.issue) with a count, plus a short trail of who hit it
 * (vm.issue_hit) so support can see which shops and people are affected.
 *
 * Phone numbers, emails, UPI IDs and tokens are scrubbed before anything is stored.
 */

export type IssueSource = "web" | "app" | "server" | "job";

export interface IssueInput {
  source: IssueSource;
  /** customer, business, admin, join, site, api, jobs */
  area: string;
  /** error, network, sync, slow, deploy */
  kind: string;
  message: string;
  detail?: string;
  /** The page, API route or job kind. */
  place?: string;
  version?: string;
  agent?: string;
  count?: number;
  account?: string | null;
  shop?: string | null;
  device?: string | null;
  note?: string;
}

const cap = (text: unknown, max: number) => String(text ?? "").slice(0, max);

/** Removes personal details: phone numbers, emails and UPI IDs, long tokens. */
export function scrub(text: string) {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)*/g, "[email or UPI]")
    .replace(/(\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, "[phone]")
    .replace(/\b(Bearer\s+)?[A-Za-z0-9_-]{32,}\b/g, "[token]");
}

/** The same problem from many devices or deploys gets the same key. */
export function fingerprint(issue: Pick<IssueInput, "source" | "kind" | "message" | "detail" | "place">) {
  const message = scrub(issue.message)
    .replace(/\b[0-9a-f]{8,}\b/gi, ":id")
    .replace(/\d+/g, "#")
    .slice(0, 200);
  const frame =
    (issue.detail ?? "")
      .split("\n")
      .map((line) => line.trim())
      .find((line) => /^at\s|@\S+:\d+/.test(line)) ?? "";
  const where = frame
    .replace(/https?:\/\/[^/\s)]+/g, "")
    .replace(/[?#][^\s):]*/g, "")
    .replace(/[.-][0-9a-f]{6,}(?=[./])/gi, "")
    .replace(/:\d+(:\d+)?/g, "");
  const place = (issue.place ?? "").replace(/\/[^/]*\d[^/]*/g, "/:id").split("?")[0];
  return createHash("sha256").update(`${issue.source}|${issue.kind}|${message}|${where}|${place}`).digest("hex").slice(0, 24);
}

function clean(issue: IssueInput) {
  return {
    fingerprint: fingerprint(issue),
    source: issue.source,
    area: cap(issue.area, 20) || "unknown",
    kind: cap(issue.kind, 20) || "error",
    message: scrub(cap(issue.message, 300)) || "Unknown problem",
    detail: scrub(cap(issue.detail, 4_000)),
    place: scrub(cap(issue.place, 200)),
    version: cap(issue.version, 40),
    agent: cap(issue.agent, 200),
    count: Math.max(1, Math.min(1_000, Math.floor(issue.count ?? 1))),
    account: issue.account ? cap(issue.account, 64) : null,
    shop: issue.shop ? cap(issue.shop, 64) : null,
    device: issue.device ? cap(issue.device, 64) : null,
    note: scrub(cap(issue.note, 500))
  };
}

/** Writes a batch of problems: one upsert for the issues, one insert for who hit them. */
export async function recordIssues(items: IssueInput[]) {
  if (!items.length) return;
  const rows = items.slice(0, 50).map(clean);
  // One row per issue in the upsert (Postgres refuses to update the same row twice in one statement).
  const byKey = new Map<string, (typeof rows)[number] & { hits: number }>();
  for (const row of rows) {
    const known = byKey.get(row.fingerprint);
    if (known) known.hits += row.count;
    else byKey.set(row.fingerprint, { ...row, hits: row.count });
  }
  const issues = [...byKey.values()];
  await query(
    `INSERT INTO vm.issue (fingerprint, source, area, kind, message, detail, place, hits, last_version, last_agent)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::bigint[], $9::text[], $10::text[])
     ON CONFLICT (fingerprint) DO UPDATE SET
       hits = vm.issue.hits + EXCLUDED.hits,
       last_seen = now(),
       detail = CASE WHEN EXCLUDED.detail <> '' THEN EXCLUDED.detail ELSE vm.issue.detail END,
       place = CASE WHEN EXCLUDED.place <> '' THEN EXCLUDED.place ELSE vm.issue.place END,
       last_version = COALESCE(NULLIF(EXCLUDED.last_version, ''), vm.issue.last_version),
       last_agent = COALESCE(NULLIF(EXCLUDED.last_agent, ''), vm.issue.last_agent),
       status = CASE WHEN vm.issue.status = 'resolved' THEN 'open' ELSE vm.issue.status END,
       resolved_at = CASE WHEN vm.issue.status = 'resolved' THEN NULL ELSE vm.issue.resolved_at END`,
    [
      issues.map((i) => i.fingerprint),
      issues.map((i) => i.source),
      issues.map((i) => i.area),
      issues.map((i) => i.kind),
      issues.map((i) => i.message),
      issues.map((i) => i.detail),
      issues.map((i) => i.place),
      issues.map((i) => i.hits),
      issues.map((i) => i.version),
      issues.map((i) => i.agent)
    ]
  );
  await query(
    `INSERT INTO vm.issue_hit (fingerprint, account_id, shop_id, device, version, agent, place, note, hits)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::int[])`,
    [
      rows.map((r) => r.fingerprint),
      rows.map((r) => r.account),
      rows.map((r) => r.shop),
      rows.map((r) => r.device),
      rows.map((r) => r.version),
      rows.map((r) => r.agent),
      rows.map((r) => r.place),
      rows.map((r) => r.note),
      rows.map((r) => r.count)
    ]
  );
}

// ---------- The server's own failures ----------

/** Per instance: the server writes each problem at most once a minute and counts the rest. */
const written = new Map<string, number>();
const extra = new Map<string, number>();

/**
 * Records a server failure without waiting and without ever throwing: a broken database must not
 * turn one error into two.
 */
export function captureServer(error: unknown, context: { place: string; area?: string; kind?: string; account?: string | null; shop?: string | null; device?: string | null; source?: IssueSource }) {
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    const issue: IssueInput = {
      source: context.source ?? "server",
      area: context.area ?? "api",
      kind: context.kind ?? "error",
      message: `${err.name !== "Error" ? `${err.name}: ` : ""}${err.message}`,
      detail: err.stack ?? "",
      place: context.place,
      version: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 12),
      account: context.account ?? null,
      shop: context.shop ?? null,
      device: context.device ?? null
    };
    const key = fingerprint(issue);
    const last = written.get(key) ?? 0;
    if (Date.now() - last < 60_000) {
      extra.set(key, (extra.get(key) ?? 0) + 1);
      return;
    }
    written.set(key, Date.now());
    if (written.size > 1_000) written.clear();
    void recordIssues([issue]).catch(() => undefined);
  } catch {
    // never throw from here
  }
}

/** Adds the repeats counted since the last write (called with the metrics flush). */
export async function flushIssueCounts() {
  if (!extra.size) return;
  const entries = [...extra.entries()];
  extra.clear();
  await query(
    `UPDATE vm.issue i SET hits = i.hits + x.n, last_seen = now()
       FROM unnest($1::text[], $2::bigint[]) AS x(f, n) WHERE i.fingerprint = x.f`,
    [entries.map(([key]) => key), entries.map(([, n]) => n)]
  ).catch(() => undefined);
}
