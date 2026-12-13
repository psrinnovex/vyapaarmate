"use client";

import Link from "@/ui/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Act, Icon, Inp, Sheet, toast } from "@/ui/vm";
import { api } from "@/features/sync/account";
import { ago, count, date, time } from "@/features/sync/format";
import { useNow } from "@/features/sync/react";

// ---------- What the server sends (server/ops/admin.ts) ----------

interface Summary {
  ready: boolean;
  live: { devices: number; instances: number };
  hour: { requests: number; errors: number; average: number | null; slowest: number | null };
  push: { count: number; average: number | null; slowest: number | null };
  confirm: { count: number; average: number | null; slowest: number | null };
  sync: { events: number; rejected: number };
  series: { at: number; requests: number; errors: number }[];
  routes: { name: string; requests: number; errors: number; average: number; slowest: number }[];
  jobs: { queued: number; late: number; dead: number; recent: { id: string; kind: string; shopId: string | null; attempts: number; error: string; at: number }[] };
  webhooks: { waiting: number };
  issues: { open: number; fresh: number; people: number };
}

interface IssueRow {
  id: string;
  source: "web" | "app" | "server" | "job";
  area: string;
  kind: string;
  message: string;
  place: string;
  status: "open" | "resolved" | "muted";
  hits: number;
  day: number;
  people: number;
  shops: number;
  first: number;
  last: number;
  version: string;
}

interface IssueDetail {
  issue: IssueRow & { detail: string; agent: string; resolvedAt: number | null };
  hits: { at: number; who: string; accountId: string | null; shopId: string | null; shop: string; device: string; version: string; agent: string; place: string; note: string; count: number }[];
  days: { day: string; hits: number }[];
}

const SOURCE_WORD: Record<string, string> = { web: "Website", app: "Phone app", server: "Server", job: "Background job" };
const AREA_WORD: Record<string, string> = { customer: "customers", business: "businesses", admin: "team", join: "joining", site: "website", api: "API", jobs: "jobs" };
const KIND_WORD: Record<string, string> = { error: "Crash", network: "Network", sync: "Sync", slow: "Slow", deploy: "After a release", "gave-up": "Gave up", retrying: "Retrying" };

const ms = (n: number | null) => (n === null ? "None yet" : n >= 1_000 ? `${(n / 1_000).toFixed(1)} s` : `${n} ms`);
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(part / whole < 0.01 ? 2 : 1)}%` : "0%");
const routeWord = (name: string) =>
  name
    .replace(/^api\.v2\./, "")
    .replace(/\.(post|patch|delete|put)$/, (m) => ` (${m.slice(1).toUpperCase()})`)
    .replace(/\./g, " / ");

async function patchIssue(id: string, status: IssueRow["status"]) {
  const response = await fetch(`/api/v2/admin/ops/issues/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
    credentials: "include"
  });
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't save. Try again.");
}

/** Reads one admin endpoint every `every` ms while the page is showing. */
function usePolled<T>(path: string, every: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const load = useCallback(() => {
    api<T>(path)
      .then((d) => {
        setData(d);
        setError(null);
        setAt(Date.now());
      })
      .catch((e: Error) => setError(e.message));
  }, [path]);
  useEffect(() => {
    load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && load(), every);
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load, every]);
  return { data, error, at, reload: load };
}

function Card({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: { text: string; cls: string } }) {
  return (
    <div className="card" style={{ flex: "1 1 210px", padding: 14, minWidth: 0 }}>
      <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span className="muted" style={{ fontSize: 13 }}>
          {label}
        </span>
        {tone && <span className={`chip ${tone.cls}`}>{tone.text}</span>}
      </p>
      <p className="num" style={{ fontSize: 30, marginTop: 4 }}>
        {value}
      </p>
      {sub && (
        <p className="muted" style={{ fontSize: 13 }}>
          {sub}
        </p>
      )}
    </div>
  );
}

/** Requests (black) and errors (red) per half hour over the last day. */
function Chart({ series }: { series: Summary["series"] }) {
  const width = 600;
  const height = 120;
  const top = Math.max(1, ...series.map((p) => p.requests));
  const bar = series.length ? width / Math.max(48, series.length) : width / 48;
  return (
    <div className="panel" style={{ padding: 14, marginTop: 8 }}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label={`Requests over the last 24 hours, busiest half hour ${count(top)}`}>
        {series.map((p, i) => {
          const h = Math.max(1, Math.round((p.requests / top) * (height - 10)));
          const e = p.errors ? Math.max(2, Math.round((p.errors / top) * (height - 10))) : 0;
          const x = Math.round(i * bar);
          return (
            <g key={p.at}>
              <rect x={x} y={height - h} width={Math.max(2, bar - 2)} height={h} fill="#000" opacity={0.85} rx={1} />
              {e > 0 && <rect x={x} y={height - e} width={Math.max(2, bar - 2)} height={e} fill="#c21f1f" rx={1} />}
            </g>
          );
        })}
      </svg>
      <p className="muted" style={{ fontSize: 12 }}>
        Each bar is half an hour; red is the part that failed. The right end is now
      </p>
    </div>
  );
}

function IssueSheet({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  // Kept with the issue it belongs to, so another issue's details never show, even if they arrive late.
  const [loaded, setLoaded] = useState<{ id: string; detail: IssueDetail } | null>(null);
  const detail = loaded && loaded.id === id ? loaded.detail : null;
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!id) return;
    let live = true;
    api<IssueDetail>(`/api/v2/admin/ops/issues/${encodeURIComponent(id)}`)
      .then((d) => live && setLoaded({ id, detail: d }))
      .catch((e: Error) => live && toast(e.message, { tone: "bad" }));
    return () => {
      live = false;
    };
  }, [id]);
  const set = async (status: IssueRow["status"]) => {
    if (!id) return;
    setBusy(true);
    try {
      await patchIssue(id, status);
      toast(status === "resolved" ? "Marked resolved. It reopens by itself if it happens again." : status === "muted" ? "Muted. It stays counted but leaves the open list." : "Open again", { tone: "ok" });
      onChanged();
      onClose();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  const i = detail?.issue;
  const top = Math.max(1, ...(detail?.days.map((d) => d.hits) ?? [1]));
  const copy = async () => {
    if (!i) return;
    const text = `${KIND_WORD[i.kind] ?? i.kind}: ${i.message}\nWhere: ${i.place || "Not known"} (${SOURCE_WORD[i.source]}, ${AREA_WORD[i.area] ?? i.area})\nSeen ${count(i.hits)} times, first ${date(i.first)}, last ${date(i.last)} ${time(i.last)}\nVersion ${i.version || "not known"}`;
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied for a ticket or a message", { tone: "ok" });
    } catch {
      toast("Couldn't copy here", { tone: "bad" });
    }
  };
  return (
    <Sheet open={!!id} onClose={onClose} label="Issue" dialog>
      {!i ? (
        <p className="muted">Loading the issue</p>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          <div>
            <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span className={`chip ${i.status === "open" ? "bad" : i.status === "resolved" ? "ok" : ""}`}>{i.status === "open" ? "Open" : i.status === "resolved" ? "Resolved" : "Muted"}</span>
              <span className="chip">{KIND_WORD[i.kind] ?? i.kind}</span>
              <span className="chip">
                {SOURCE_WORD[i.source]}, {AREA_WORD[i.area] ?? i.area}
              </span>
            </p>
            <p className="d" style={{ fontSize: 22, marginTop: 8, overflowWrap: "anywhere" }}>
              {i.message}
            </p>
            <p className="muted" style={{ fontSize: 14, marginTop: 4, overflowWrap: "anywhere" }}>
              {i.place || "Place not known"}
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            <div className="panel" style={{ padding: 10 }}>
              <p className="muted" style={{ fontSize: 12 }}>
                Times seen
              </p>
              <p className="num" style={{ fontSize: 22 }}>
                {count(i.hits)}
              </p>
            </div>
            <div className="panel" style={{ padding: 10 }}>
              <p className="muted" style={{ fontSize: 12 }}>
                First seen
              </p>
              <p style={{ fontSize: 14, fontWeight: 600 }}>{date(i.first)}</p>
            </div>
            <div className="panel" style={{ padding: 10 }}>
              <p className="muted" style={{ fontSize: 12 }}>
                Last seen
              </p>
              <p style={{ fontSize: 14, fontWeight: 600 }}>
                {date(i.last)}, {time(i.last)}
              </p>
            </div>
          </div>
          {detail.days.length > 0 && (
            <div>
              <p style={{ fontWeight: 600, fontSize: 14 }}>Last 7 days</p>
              <div style={{ display: "flex", gap: 6, alignItems: "flex-end", height: 56, marginTop: 6 }} aria-label="Times seen each day">
                {detail.days.map((d) => (
                  <div key={d.day} title={`${d.day}: ${d.hits}`} style={{ flex: 1, display: "grid", gap: 2, justifyItems: "center" }}>
                    <span style={{ width: "100%", height: Math.max(3, Math.round((d.hits / top) * 40)), background: "#000", borderRadius: 3 }} />
                    <span className="muted" style={{ fontSize: 11 }}>
                      {d.day.slice(8)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {i.detail && (
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>Technical detail</summary>
              <pre style={{ marginTop: 6, maxHeight: 220, overflow: "auto", background: "#f2f4f0", borderRadius: 8, padding: 10, fontSize: 12, lineHeight: 1.45, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{i.detail}</pre>
            </details>
          )}
          <div>
            <p style={{ fontWeight: 600, fontSize: 14 }}>Who hit it</p>
            {!detail.hits.length && <p className="muted" style={{ fontSize: 14 }}>Nobody in the last 30 days</p>}
            {detail.hits.map((h, n) => (
              <div key={`${h.at}-${n}`} style={{ padding: "8px 0", borderBottom: "1px solid #dfe3dc", fontSize: 14, lineHeight: 1.4 }}>
                <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <b style={{ overflowWrap: "anywhere" }}>{h.who}</b>
                  <span className="muted">
                    {date(h.at)}, {time(h.at)}
                    {h.count > 1 ? `, ${h.count} times` : ""}
                  </span>
                </p>
                <p className="muted" style={{ overflowWrap: "anywhere" }}>
                  {h.shopId ? (
                    <Link href={`/admin/shops/${h.shopId}`} transitionTypes={["nav-forward"]}>
                      {h.shop || h.shopId}
                    </Link>
                  ) : null}
                  {h.shopId ? ", " : ""}
                  {h.place || "place not known"}
                  {h.version ? `, version ${h.version}` : ""}
                  {h.agent ? `, ${h.agent.slice(0, 80)}` : ""}
                </p>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            {i.status !== "resolved" ? (
              <button type="button" className={`btn signal sm${busy ? " busy" : ""}`} onClick={() => void set("resolved")}>
                Resolve
              </button>
            ) : (
              <button type="button" className={`btn out sm${busy ? " busy" : ""}`} onClick={() => void set("open")}>
                Reopen
              </button>
            )}
            {i.status !== "muted" ? (
              <button type="button" className="btn out sm" onClick={() => void set("muted")}>
                Mute
              </button>
            ) : (
              <button type="button" className="btn out sm" onClick={() => void set("open")}>
                Unmute
              </button>
            )}
            <button type="button" className="btn out sm" onClick={() => void copy()}>
              Copy
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

const STATUS_TABS = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
  { value: "muted", label: "Muted" },
  { value: "all", label: "All" }
] as const;
const SOURCE_TABS = [
  { value: "", label: "Everywhere" },
  { value: "web", label: "Website" },
  { value: "app", label: "Phone apps" },
  { value: "server", label: "Server" },
  { value: "job", label: "Background jobs" }
] as const;

function Issues() {
  const params = useSearchParams();
  const shop = params.get("shop") ?? "";
  const [status, setStatus] = useState<(typeof STATUS_TABS)[number]["value"]>("open");
  const [source, setSource] = useState<(typeof SOURCE_TABS)[number]["value"]>("");
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const now = useNow(30_000);
  useEffect(() => {
    const t = window.setTimeout(() => setQ(typed.trim()), 300);
    return () => window.clearTimeout(t);
  }, [typed]);
  const path = useMemo(() => `/api/v2/admin/ops/issues?${new URLSearchParams({ status, source, q, shop }).toString()}`, [status, source, q, shop]);
  const { data, error, reload } = usePolled<{ issues: IssueRow[] }>(path, 30_000);
  const issues = data?.issues ?? [];
  return (
    <section style={{ marginTop: 24 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <p className="d" style={{ fontSize: 22, flex: 1 }}>
          Problems people hit
        </p>
        {shop && (
          <Link className="chip ink" href="/admin/health" style={{ textDecoration: "none" }}>
            One shop only <Icon name="close" size={14} />
          </Link>
        )}
      </div>
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        From the website, the phone apps and the server, grouped so the same problem shows once
      </p>
      <div role="toolbar" aria-label="Which issues" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
        {STATUS_TABS.map((t) => (
          <button key={t.value} type="button" className={`chip${status === t.value ? " ink" : ""}`} aria-pressed={status === t.value} onClick={() => setStatus(t.value)}>
            {t.label}
          </button>
        ))}
        <span style={{ width: 8 }} />
        {SOURCE_TABS.map((t) => (
          <button key={t.value || "all"} type="button" className={`chip${source === t.value ? " ink" : ""}`} aria-pressed={source === t.value} onClick={() => setSource(t.value)}>
            {t.label}
          </button>
        ))}
      </div>
      <Inp type="search" placeholder="Search the message or the page" aria-label="Search issues" value={typed} onChange={(e) => setTyped(e.target.value)} pre={<Icon name="search" size={18} style={{ marginRight: 8 }} />} style={{ marginTop: 10, maxWidth: 420 }} />
      {error && (
        <p className="field-error" style={{ marginTop: 10 }}>
          {error}
        </p>
      )}
      <div style={{ marginTop: 8 }}>
        {data && !issues.length && (
          <p className="panel" style={{ padding: "12px 14px", fontSize: 15 }}>
            {status === "open" ? "No open problems. New ones show here within a minute" : "Nothing here"}
          </p>
        )}
        {issues.map((i) => (
          <button
            key={i.id}
            type="button"
            onClick={() => setOpen(i.id)}
            style={{ display: "flex", gap: 12, width: "100%", alignItems: "center", padding: "12px 0", border: 0, borderBottom: "1px solid #dfe3dc", background: "transparent", font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" }}
          >
            <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                <span className={`chip ${i.source === "server" || i.source === "job" ? "bad" : i.kind === "error" ? "wait" : ""}`} style={{ height: 22, fontSize: 12 }}>
                  {SOURCE_WORD[i.source]}
                </span>
                <span className="chip" style={{ height: 22, fontSize: 12 }}>
                  {KIND_WORD[i.kind] ?? i.kind}, {AREA_WORD[i.area] ?? i.area}
                </span>
              </span>
              <b style={{ overflowWrap: "anywhere" }}>{i.message}</b>
              <br />
              <span className="muted" style={{ fontSize: 13, overflowWrap: "anywhere" }}>
                {i.place || "Place not known"}, last {ago(i.last, now)}
              </span>
            </span>
            <span style={{ textAlign: "right", flexShrink: 0, fontSize: 13, lineHeight: 1.4 }}>
              <span className="num" style={{ fontSize: 20 }}>
                {count(i.day)}
              </span>
              <span className="muted"> today</span>
              <br />
              <span className="muted">
                {[i.people ? `${i.people} ${i.people === 1 ? "person" : "people"}` : "", i.shops ? `${i.shops} ${i.shops === 1 ? "shop" : "shops"}` : ""].filter(Boolean).join(", ") || "This week"}
              </span>
            </span>
          </button>
        ))}
      </div>
      <IssueSheet id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </section>
  );
}

/** A21 System health with real numbers: what the server and every device report. */
export function HealthLive() {
  const { data: s, error, at } = usePolled<Summary>("/api/v2/admin/ops", 20_000);
  const now = useNow(15_000);
  const errorShare = s ? s.hour.errors / Math.max(1, s.hour.requests) : 0;
  return (
    <>
      <p className="muted" style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, marginTop: 6 }}>
        <span className="live" style={{ width: 8, height: 8 }} />
        {at ? `Updated ${ago(at, now)}, every 20 seconds` : "Loading the numbers"}
        {error ? `. ${error}` : ""}
      </p>
      {s && !s.ready && (
        <p className="panel" style={{ padding: "12px 14px", marginTop: 12, fontSize: 15 }}>
          Numbers start once the server has counted its first minute. If this stays, apply the database update 0009 (scripts/db/migrate.ts).
        </p>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 14 }}>
        <Card label="Apps open right now" value={s ? count(s.live.devices) : "…"} sub={s ? `Live on ${s.live.instances} ${s.live.instances === 1 ? "server" : "servers"}` : undefined} tone={{ text: "Live", cls: "ok" }} />
        <Card
          label="Requests, last hour"
          value={s ? count(s.hour.requests) : "…"}
          sub={s ? `${pct(s.hour.errors, s.hour.requests)} failed, average ${ms(s.hour.average)}` : undefined}
          tone={s ? (errorShare > 0.02 ? { text: "Look", cls: "bad" } : errorShare > 0.005 ? { text: "Watch", cls: "wait" } : { text: "Normal", cls: "ok" }) : undefined}
        />
        <Card
          label="A save reaches everyone in"
          value={s ? ms(s.confirm.average ?? s.push.average) : "…"}
          sub={s ? `Slowest ${ms(s.confirm.slowest ?? s.push.slowest)}, ${count(s.sync.events)} changes this hour` : undefined}
          tone={s && (s.confirm.average ?? s.push.average ?? 0) > 2_000 ? { text: "Slow", cls: "wait" } : { text: "Normal", cls: "ok" }}
        />
        <Card
          label="Background work waiting"
          value={s ? count(s.jobs.queued) : "…"}
          sub={s ? `${s.jobs.late} late, ${s.jobs.dead} gave up today` : undefined}
          tone={s ? (s.jobs.dead || s.jobs.late > 10 ? { text: "Look", cls: "bad" } : s.jobs.late ? { text: "Busy", cls: "wait" } : { text: "Normal", cls: "ok" }) : undefined}
        />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
        <Card label="Open problems" value={s ? count(s.issues.open) : "…"} sub={s ? `${s.issues.fresh} seen this hour, by ${s.issues.people} ${s.issues.people === 1 ? "person" : "people"}` : undefined} tone={s && s.issues.fresh ? { text: "Look", cls: "wait" } : { text: "Quiet", cls: "ok" }} />
        <Card label="Payment callbacks waiting" value={s ? count(s.webhooks.waiting) : "…"} sub="Older than 5 minutes" tone={s && s.webhooks.waiting ? { text: "Look", cls: "bad" } : { text: "Normal", cls: "ok" }} />
        <Card label="Changes refused, last hour" value={s ? count(s.sync.rejected) : "…"} sub="By the rules, like a sold-out item; a jump means something changed" />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: 20 }}>
        <section style={{ flex: "1 1 360px", minWidth: 0 }}>
          <p className="d" style={{ fontSize: 22 }}>
            Requests, last 24 hours
          </p>
          {s ? <Chart series={s.series} /> : <div className="panel" style={{ height: 150, marginTop: 8 }} />}
        </section>
        <section style={{ flex: "1 1 360px", minWidth: 0 }}>
          <p className="d" style={{ fontSize: 22 }}>
            Busiest, last hour
          </p>
          <div style={{ overflowX: "auto", marginTop: 8 }}>
            <table className="tbl" style={{ minWidth: 420 }}>
              <thead>
                <tr>
                  <th>Where</th>
                  <th style={{ textAlign: "right" }}>Requests</th>
                  <th style={{ textAlign: "right" }}>Failed</th>
                  <th style={{ textAlign: "right" }}>Average</th>
                </tr>
              </thead>
              <tbody>
                {(s?.routes ?? []).map((r) => (
                  <tr key={r.name}>
                    <td style={{ overflowWrap: "anywhere" }}>{routeWord(r.name)}</td>
                    <td className="num" style={{ textAlign: "right" }}>
                      {count(r.requests)}
                    </td>
                    <td className="num" style={{ textAlign: "right", color: r.errors ? "#c21f1f" : undefined }}>
                      {count(r.errors)}
                    </td>
                    <td className="num" style={{ textAlign: "right" }}>
                      {ms(r.average)}
                    </td>
                  </tr>
                ))}
                {s && !s.routes.length && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No requests counted in the last hour
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {s && s.jobs.recent.length > 0 && (
        <section style={{ marginTop: 20 }}>
          <p className="d" style={{ fontSize: 22 }}>
            Background work that gave up
          </p>
          {s.jobs.recent.map((j) => (
            <div key={j.id} style={{ padding: "10px 0", borderBottom: "1px solid #dfe3dc", fontSize: 14, lineHeight: 1.4 }}>
              <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <b>{j.kind}</b>
                <span className="muted">
                  {date(j.at)}, {time(j.at)}, {j.attempts} tries
                </span>
              </p>
              <p className="muted" style={{ overflowWrap: "anywhere" }}>
                {j.shopId ? (
                  <>
                    <Link href={`/admin/shops/${j.shopId}`} transitionTypes={["nav-forward"]}>
                      {j.shopId}
                    </Link>
                    {", "}
                  </>
                ) : null}
                {j.error || "No message"}
              </p>
            </div>
          ))}
        </section>
      )}
      <Issues />
      <p className="muted" style={{ fontSize: 13, marginTop: 16 }}>
        Phone numbers, emails, UPI IDs and tokens are removed before anything is stored.{" "}
        <Act style={{ fontSize: 13 }} onClick={() => toast("Issues keep who hit them for 30 days and request counts for 14 days.", { tone: "info", ms: 5000 })}>
          How long it is kept
        </Act>
      </p>
    </>
  );
}
