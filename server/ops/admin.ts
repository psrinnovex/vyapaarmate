import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { requireTeamAction } from "@/server/admin/roles";
import type { Grant } from "@/server/sync/visibility";

/** System health for the VyapaarMate team: live connections, requests, jobs, payments callbacks and issues. */

const onlyAdmin = (grant: Grant) => {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
};

const num = (value: unknown) => Number(value ?? 0) || 0;

/** Reads that need migration 0009 answer empty until it is applied, instead of failing the page. */
async function safe<T>(rows: Promise<T[]>): Promise<T[]> {
  try {
    return await rows;
  } catch {
    return [];
  }
}

export async function opsSummary(grant: Grant) {
  onlyAdmin(grant);
  const [liveRow] = await safe(query<{ streams: string; instances: string }>("SELECT coalesce(sum(streams), 0) AS streams, count(*) AS instances FROM vm.instance WHERE seen_at > now() - interval '2 minutes'"));
  const [hour] = await safe(
    query<{ count: string; errors: string; total: string; slowest: number }>(
      "SELECT coalesce(sum(count), 0) AS count, coalesce(sum(errors), 0) AS errors, coalesce(sum(total_ms), 0) AS total, coalesce(max(max_ms), 0) AS slowest FROM vm.metric WHERE bucket > now() - interval '1 hour' AND name LIKE 'api.%'"
    )
  );
  const pushRows = await safe(
    query<{ name: string; count: string; total: string; slowest: number }>(
      "SELECT name, coalesce(sum(count), 0) AS count, coalesce(sum(total_ms), 0) AS total, coalesce(max(max_ms), 0) AS slowest FROM vm.metric WHERE bucket > now() - interval '1 hour' AND (name = 'api.v2.sync.push.post' OR name LIKE 'client.confirm.%') GROUP BY name"
    )
  );
  const avg = (rows: typeof pushRows) => {
    const count = rows.reduce((s, r) => s + num(r.count), 0);
    return { count, average: count ? Math.round(rows.reduce((s, r) => s + num(r.total), 0) / count) : null, slowest: rows.length ? Math.max(...rows.map((r) => num(r.slowest))) : null };
  };
  const series = await safe(
    query<{ at: Date; count: string; errors: string }>(
      `SELECT to_timestamp(floor(extract(epoch FROM bucket) / 1800) * 1800) AS at, sum(count) AS count, sum(errors) AS errors
         FROM vm.metric WHERE bucket > now() - interval '24 hours' AND name LIKE 'api.%' GROUP BY 1 ORDER BY 1`
    )
  );
  const routes = await safe(
    query<{ name: string; count: string; errors: string; total: string; slowest: number }>(
      `SELECT name, sum(count) AS count, sum(errors) AS errors, sum(total_ms) AS total, max(max_ms) AS slowest
         FROM vm.metric WHERE bucket > now() - interval '1 hour' AND name LIKE 'api.%' GROUP BY name ORDER BY sum(count) DESC LIMIT 8`
    )
  );
  const [jobs] = await query<{ queued: string; late: string; dead: string }>(
    `SELECT count(*) FILTER (WHERE status = 'queued') AS queued,
            count(*) FILTER (WHERE status = 'queued' AND run_after < now() - interval '5 minutes') AS late,
            count(*) FILTER (WHERE status = 'dead' AND created_at > now() - interval '24 hours') AS dead
       FROM vm.job WHERE status IN ('queued', 'dead')`
  );
  const deadJobs = await query<{ id: string; kind: string; shop_id: string | null; attempts: number; last_error: string | null; created_at: Date }>(
    "SELECT id, kind, shop_id, attempts, last_error, created_at FROM vm.job WHERE status = 'dead' ORDER BY created_at DESC LIMIT 8"
  );
  const [webhooks] = await query<{ waiting: string }>("SELECT count(*) AS waiting FROM vm.webhook WHERE handled_at IS NULL AND received_at < now() - interval '5 minutes'");
  const [issues] = await safe(
    query<{ open: string; fresh: string; people: string }>(
      `SELECT count(*) FILTER (WHERE status = 'open') AS open,
              count(*) FILTER (WHERE status = 'open' AND last_seen > now() - interval '1 hour') AS fresh,
              (SELECT count(DISTINCT coalesce(account_id, device)) FROM vm.issue_hit WHERE at > now() - interval '1 hour') AS people
         FROM vm.issue`
    )
  );
  const [sync] = await query<{ events: string; rejected: string }>(
    `SELECT (SELECT count(*) FROM vm.event WHERE created_at > now() - interval '1 hour') AS events,
            (SELECT count(*) FROM vm.mutation WHERE created_at > now() - interval '1 hour' AND NOT ok) AS rejected`
  );
  const ready = Boolean(hour || liveRow);
  return {
    ready,
    live: { devices: num(liveRow?.streams), instances: num(liveRow?.instances) },
    hour: { requests: num(hour?.count), errors: num(hour?.errors), average: num(hour?.count) ? Math.round(num(hour?.total) / num(hour?.count)) : null, slowest: hour ? num(hour.slowest) : null },
    push: avg(pushRows.filter((r) => r.name === "api.v2.sync.push.post")),
    confirm: avg(pushRows.filter((r) => r.name.startsWith("client.confirm."))),
    sync: { events: num(sync?.events), rejected: num(sync?.rejected) },
    series: series.map((r) => ({ at: new Date(r.at).getTime(), requests: num(r.count), errors: num(r.errors) })),
    routes: routes.map((r) => ({ name: r.name, requests: num(r.count), errors: num(r.errors), average: num(r.count) ? Math.round(num(r.total) / num(r.count)) : 0, slowest: num(r.slowest) })),
    jobs: { queued: num(jobs?.queued), late: num(jobs?.late), dead: num(jobs?.dead), recent: deadJobs.map((j) => ({ id: String(j.id), kind: j.kind, shopId: j.shop_id, attempts: j.attempts, error: (j.last_error ?? "").slice(0, 300), at: new Date(j.created_at).getTime() })) },
    webhooks: { waiting: num(webhooks?.waiting) },
    issues: { open: num(issues?.open), fresh: num(issues?.fresh), people: num(issues?.people) }
  };
}

export interface IssueFilter {
  status: "open" | "resolved" | "muted" | "all";
  source: "" | "web" | "app" | "server" | "job";
  q: string;
  shop: string;
}

export async function listIssues(grant: Grant, filter: IssueFilter) {
  onlyAdmin(grant);
  const rows = await safe(
    query<{ fingerprint: string; source: string; area: string; kind: string; message: string; place: string; status: string; hits: string; first_seen: Date; last_seen: Date; last_version: string | null; day: string; people: string; shops: string }>(
      `SELECT i.fingerprint, i.source, i.area, i.kind, i.message, i.place, i.status, i.hits, i.first_seen, i.last_seen, i.last_version,
              (SELECT coalesce(sum(h.hits), 0) FROM vm.issue_hit h WHERE h.fingerprint = i.fingerprint AND h.at > now() - interval '24 hours') AS day,
              (SELECT count(DISTINCT coalesce(h.account_id, h.device)) FROM vm.issue_hit h WHERE h.fingerprint = i.fingerprint AND h.at > now() - interval '7 days') AS people,
              (SELECT count(DISTINCT h.shop_id) FROM vm.issue_hit h WHERE h.fingerprint = i.fingerprint AND h.at > now() - interval '7 days') AS shops
         FROM vm.issue i
        WHERE ($1 = 'all' OR i.status = $1)
          AND ($2 = '' OR i.source = $2)
          AND ($3 = '' OR i.message ILIKE '%' || $3 || '%' OR i.place ILIKE '%' || $3 || '%')
          AND ($4 = '' OR EXISTS (SELECT 1 FROM vm.issue_hit h WHERE h.fingerprint = i.fingerprint AND h.shop_id = $4))
        ORDER BY i.last_seen DESC LIMIT 100`,
      [filter.status, filter.source, filter.q.replace(/[%_\\]/g, ""), filter.shop]
    )
  );
  return {
    issues: rows.map((r) => ({
      id: r.fingerprint,
      source: r.source,
      area: r.area,
      kind: r.kind,
      message: r.message,
      place: r.place,
      status: r.status,
      hits: num(r.hits),
      day: num(r.day),
      people: num(r.people),
      shops: num(r.shops),
      first: new Date(r.first_seen).getTime(),
      last: new Date(r.last_seen).getTime(),
      version: r.last_version ?? ""
    }))
  };
}

export async function issueDetail(grant: Grant, id: string) {
  onlyAdmin(grant);
  const [issue] = await query<{ fingerprint: string; source: string; area: string; kind: string; message: string; detail: string; place: string; status: string; hits: string; first_seen: Date; last_seen: Date; resolved_at: Date | null; last_version: string | null; last_agent: string | null }>(
    "SELECT * FROM vm.issue WHERE fingerprint = $1",
    [id]
  );
  if (!issue) throw new HttpError(404, "This issue is no longer there.");
  const hits = await query<{ at: Date; account_id: string | null; shop_id: string | null; device: string | null; version: string | null; agent: string | null; place: string | null; note: string | null; hits: number; name: string | null; role: string | null; shop_name: string | null }>(
    `SELECT h.at, h.account_id, h.shop_id, h.device, h.version, h.agent, h.place, h.note, h.hits, a.name, a.role, r.data->>'name' AS shop_name
       FROM vm.issue_hit h
       LEFT JOIN vm.account a ON a.id = h.account_id
       LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = h.shop_id
      WHERE h.fingerprint = $1 ORDER BY h.at DESC LIMIT 40`,
    [id]
  );
  const days = await query<{ day: string; hits: string }>(
    `SELECT to_char(h.at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, sum(h.hits) AS hits
       FROM vm.issue_hit h WHERE h.fingerprint = $1 AND h.at > now() - interval '7 days' GROUP BY 1 ORDER BY 1`,
    [id]
  );
  return {
    issue: {
      id: issue.fingerprint,
      source: issue.source,
      area: issue.area,
      kind: issue.kind,
      message: issue.message,
      detail: issue.detail,
      place: issue.place,
      status: issue.status,
      hits: num(issue.hits),
      first: new Date(issue.first_seen).getTime(),
      last: new Date(issue.last_seen).getTime(),
      resolvedAt: issue.resolved_at ? new Date(issue.resolved_at).getTime() : null,
      version: issue.last_version ?? "",
      agent: issue.last_agent ?? ""
    },
    hits: hits.map((h) => ({
      at: new Date(h.at).getTime(),
      who: h.name ? `${h.name}${h.role ? `, ${h.role}` : ""}` : h.account_id ? "Signed-in person" : "Not signed in",
      accountId: h.account_id,
      shopId: h.shop_id,
      shop: h.shop_name ?? "",
      device: h.device ?? "",
      version: h.version ?? "",
      agent: h.agent ?? "",
      place: h.place ?? "",
      note: h.note ?? "",
      count: h.hits
    })),
    days: days.map((d) => ({ day: d.day, hits: num(d.hits) }))
  };
}

export async function setIssueStatus(grant: Grant, id: string, status: "open" | "resolved" | "muted") {
  requireTeamAction(grant, "ops.issue");
  const rows = await query("UPDATE vm.issue SET status = $2, resolved_at = CASE WHEN $2 = 'resolved' THEN now() ELSE NULL END WHERE fingerprint = $1 RETURNING fingerprint", [id, status]);
  if (!rows.length) throw new HttpError(404, "This issue is no longer there.");
  return { ok: true };
}
