"use client";

import Link from "@/ui/link";
import { AnimatePresence } from "framer-motion";
import { useMemo, type ReactNode } from "react";
import { useNow, useSnapshot } from "@/features/sync/react";
import type { opsSummary } from "@/server/ops/admin";
import { accessLine, roleName } from "@/features/team";
import { useAccount } from "@/features/sync/account";
import { useCan } from "./can";
import { HOUR } from "./data";
import { Arrive, left, Num, waited } from "./kit";
import { legalTickets } from "./legal";
import { foundingLeft, ordersToday, planCounts, useDirectory, useReady, useSyncDelay } from "./live";
import { useAdminGet } from "./team-live";

type Ops = Awaited<ReturnType<typeof opsSummary>>;

const weekdayIST = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long" });
const dayIST = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

/** "Live, Friday 27 Nov" in India time. */
export function LiveDate() {
  const now = useNow(60_000);
  const status = useSnapshot().status;
  const word = status === "offline" ? "Offline" : status === "live" || status === "syncing" ? "Live" : "Connecting";
  return (
    <span style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "14px", fontWeight: "600" }}>
      <span className="live" style={status === "offline" ? { background: "#7c847a", boxShadow: "none" } : undefined}></span>
      {word}
      {now ? `, ${weekdayIST.format(now)} ${dayIST.format(now)}` : ""}
    </span>
  );
}

function Kpi({ label, value, format }: { label: string; value: number | null; format?: (n: number) => string }) {
  return (
    <div className="panel" style={{ padding: "14px" }}>
      <p className="muted" style={{ fontSize: "13px" }}>
        {label}
      </p>
      <p style={{ fontSize: "34px" }}>
        <Num value={value} format={format} />
      </p>
    </div>
  );
}

export function OverviewKpis() {
  const snap = useSnapshot();
  const rows = useDirectory();
  const now = useNow(15_000);
  const ready = useReady();
  const delay = useSyncDelay();
  const can = useCan();
  const shops = can("shops.see");
  const today = ordersToday(snap.world, now);
  const trading = new Set(today.filter((o) => rows.find((r) => r.shop.id === o.shopId && r.state === "trading")).map((o) => o.shopId)).size;
  return (
    <div className="adm-tiles" style={{ marginTop: "16px" }}>
      {shops && can("orders.see") && <Kpi label="Shops trading today" value={ready && now ? trading : null} />}
      {can("orders.see") && <Kpi label="Orders and bookings today" value={ready && now ? today.length : null} />}
      {(shops || can("billing.see")) && <Kpi label="Founding 100 places left" value={ready ? foundingLeft(rows) : null} />}
      {can("system.see") && <Kpi label="Sync delay, 95th percentile" value={delay} format={(n) => `${n} ms`} />}
    </div>
  );
}

/** What the signed-in teammate's role covers, for everyone but an Admin. */
export function YourRole() {
  const { account } = useAccount();
  if (!account?.access || account.access === "all") return null;
  return (
    <div className="panel" style={{ padding: "12px 16px", marginTop: 16, fontSize: 15, lineHeight: 1.45 }}>
      <b>Your role: {roleName(account.job)}</b>
      <p className="muted">{accessLine(account.access)}</p>
    </div>
  );
}

interface Need {
  key: string;
  chip: { text: string; tone: string };
  body: ReactNode;
  href: string;
}

/** What waits for something this teammate's role can do. */
export function NeedsYou() {
  const can = useCan();
  const reply = can("support.reply");
  const listings = can("support.listings");
  const incidents = can("data.incident");
  const review = can("shops.review");
  const record = can("billing.record");
  const world = useSnapshot().world;
  const rows = useDirectory();
  const now = useNow(30_000);
  const ready = useReady();
  const needs = useMemo(() => {
    if (!ready || !now) return [] as Need[];
    const list: Need[] = [];
    const tone = (ms: number) => (ms < 4 * HOUR ? "bad" : "wait");
    // Public complaints, data requests and listing reports, each on its legal clock.
    for (const { t, clock } of legalTickets(world)) {
      if (!clock || !(t.type === "listing" ? listings : reply)) continue;
      const shop = t.aboutShop ? world.shops[t.aboutShop]?.name : null;
      const word = t.type === "listing" ? "Listing report" : t.type === "data" ? "Data request" : "Complaint";
      list.push({ key: t.id, chip: { text: `${left(clock.due - now)} ${clock.what}`, tone: tone(clock.due - now) }, body: <><b>{word}</b>: {shop ? `${shop}, ` : ""}{t.subject}</>, href: t.type === "listing" ? "/admin/listing-reports" : "/admin/complaints" });
    }
    for (const i of Object.values(world.incidents)) {
      if (i.closedAt || !incidents) continue;
      list.push({ key: i.id, chip: { text: `Open ${waited(now - i.startedAt)}`, tone: "bad" }, body: <><b>Data incident {i.no}</b>: {i.title}</>, href: "/admin/breach" });
    }
    for (const r of rows.filter((x) => review && x.shop.status === "PENDING").sort((a, b) => a.shop.createdAt - b.shop.createdAt)) {
      list.push({ key: r.shop.id, chip: { text: `Waiting ${waited(now - r.shop.createdAt)}`, tone: "new" }, body: <><b>Approval</b>: {r.shop.name}, {r.shop.area}</>, href: `/admin/approvals/${r.shop.id}` });
    }
    for (const r of rows.filter((x) => review && x.shop.pendingChange && !x.shop.pendingChange.declined)) {
      list.push({ key: `change-${r.shop.id}`, chip: { text: `Asked ${waited(now - r.shop.pendingChange!.at)} ago`, tone: "new" }, body: <><b>New details to check</b>: {r.shop.name}</>, href: `/admin/shops/${r.shop.slug}` });
    }
    for (const r of rows.filter((x) => record && x.shop.planClaim?.status === "open")) {
      list.push({ key: `claim-${r.shop.id}`, chip: { text: `Sent ${waited(now - r.shop.planClaim!.at)} ago`, tone: "new" }, body: <><b>Payment to check</b>: {r.shop.name} paid VyapaarMate directly</>, href: "/admin/plans" });
    }
    return list;
  }, [world, rows, now, ready, reply, listings, incidents, review, record]);
  if (!(reply || listings || incidents || review || record)) return null;
  return (
    <>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="d" style={{ fontSize: "22px" }}>
          Needs you now
        </span>
        <span className={`chip ${needs.length ? "bad" : ""}`}>
          <Num value={ready && now ? needs.length : null} className="" />
        </span>
      </p>
      <div style={{ marginTop: "8px" }}>
        <AnimatePresence key={ready && now ? "r" : "w"} initial={false}>
          {needs.map((n, i) => (
            <Arrive key={n.key}>
              <Link
                style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < needs.length - 1 ? "1px solid #dfe3dc" : undefined, textDecoration: "none" }}
                href={n.href}
                transitionTypes={["nav-forward"]}
              >
                <span className={`chip ${n.chip.tone}`}>{n.chip.text}</span>
                <span style={{ flex: "1" }}>{n.body}</span>
              </Link>
            </Arrive>
          ))}
        </AnimatePresence>
        {ready && !!now && !needs.length && <p className="muted">Nothing waits for you</p>}
      </div>
    </>
  );
}

const BARS: { key: "free" | "founding" | "growth" | "pro"; label: string; color: string }[] = [
  { key: "free", label: "Free", color: "#c4cbc1" },
  { key: "founding", label: "Founding 100 (Pro, free)", color: "#1ec926" },
  { key: "growth", label: "Growth", color: "#000" },
  { key: "pro", label: "Pro", color: "#000" }
];

export function PlanBars() {
  const can = useCan();
  const rows = useDirectory();
  const ready = useReady();
  const counts = planCounts(rows);
  const total = Math.max(1, counts.free + counts.founding + counts.growth + counts.pro);
  if (!can("shops.see") && !can("billing.see")) return null;
  return (
    <div style={{ marginBottom: 24 }}>
      <p className="d" style={{ fontSize: "22px" }}>Shops by plan</p>
      <div style={{ marginTop: "12px", display: "grid", gap: "10px" }}>
        {BARS.map((b) => (
          <div key={b.key}>
            <p style={{ display: "flex", justifyContent: "space-between", fontSize: "14px" }}>
              <span>{b.label}</span>
              <Num value={ready ? counts[b.key] : null} style={{ fontSize: "16px" }} />
            </p>
            <div style={{ height: "10px", borderRadius: "5px", background: "#f2f4f0" }}>
              <div className="adm-bar" style={{ width: ready ? `${Math.round((counts[b.key] / total) * 100)}%` : "0%", height: "100%", borderRadius: "5px", background: b.color }}></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function useHealthLines() {
  const snap = useSnapshot();
  const { data: ops } = useAdminGet<Ops>("/api/v2/admin/ops", 30_000);
  const queued = Object.values(snap.world.messages).filter((m) => m.status === "QUEUED" || m.status === "SENT").length;
  const failed = Object.values(snap.world.messages).filter((m) => m.status === "FAILED").length;
  const stream =
    snap.status === "live" ? { text: "Working", tone: "ok" } : snap.status === "syncing" ? { text: "Catching up", tone: "wait" } : snap.status === "offline" ? { text: "Offline", tone: "bad" } : { text: "Connecting", tone: "wait" };
  const whatsapp = failed ? { text: `${failed} failed`, tone: "bad" } : queued > 5 ? { text: `${queued} waiting`, tone: "wait" } : { text: "Working", tone: "ok" };
  const jobs = !ops
    ? { text: "Checking", tone: "" }
    : ops.jobs.dead
      ? { text: `${ops.jobs.dead} failed today`, tone: "bad" }
      : ops.jobs.late || ops.webhooks.waiting
        ? { text: `${ops.jobs.late + ops.webhooks.waiting} late`, tone: "wait" }
        : { text: "Working", tone: "ok" };
  return { stream, whatsapp, jobs, queued };
}

export function HealthMini() {
  return useCan()("system.see") ? <HealthLines /> : null;
}

function HealthLines() {
  const can = useCan();
  const { stream, whatsapp, jobs } = useHealthLines();
  return (
    <>
      <p className="d" style={{ fontSize: "22px" }}>System health</p>
      <div style={{ marginTop: "8px", fontSize: "14px", display: "grid", gap: "6px" }}>
        <p style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Live stream</span>
          <span className={`chip ${stream.tone}`}>{stream.text}</span>
        </p>
        {/* Counted from the messages, which come with the orders. */}
        {can("orders.see") && (
          <p style={{ display: "flex", justifyContent: "space-between" }}>
            <span>WhatsApp sending</span>
            <span className={`chip ${whatsapp.tone}`}>{whatsapp.text}</span>
          </p>
        )}
        <p style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Background jobs</span>
          <span className={`chip ${jobs.tone}`}>{jobs.text}</span>
        </p>
      </div>
    </>
  );
}
