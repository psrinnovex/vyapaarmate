"use client";

import Link from "@/ui/link";
import { useMemo, useState, type ReactNode } from "react";
import { Sheet, toast } from "@/ui/vm";
import { useNow, useSnapshot } from "@/features/sync/react";
import { grievanceLine } from "@/features/company";
import { usePlatform } from "@/features/platform-live";
import { ago, time } from "@/features/sync/format";
import { istDay, type Case, type Deletion, type Ticket, type World } from "@/features/sync/model";
import { ACK_WITHIN_MS, REPORT_CHECK_MS, RESOLVE_WITHIN_MS, SERIOUS_CHECK_MS } from "@/features/support/intake";
import { useAct, useCan } from "./can";
import { Confirm, left, Num, Row, Rows, useRowNav } from "./kit";
import { useReady } from "./live";

type Kind = NonNullable<Ticket["type"]>;

const TYPE_CHIP: Record<Kind, { text: string; tone: string }> = {
  listing: { text: "Listing report", tone: "bad" },
  complaint: { text: "Complaint", tone: "wait" },
  data: { text: "Data request", tone: "new" }
};

/** The deadline a report or complaint is working to, and what it is for. */
export function clockOf(t: Ticket, c: Case | undefined): { due: number; what: string } | null {
  if (t.status === "RESOLVED") return null;
  if (t.type === "listing") return t.status === "OPEN" ? { due: t.at + (t.priority === "HIGH" ? SERIOUS_CHECK_MS : REPORT_CHECK_MS), what: "left" } : null;
  if (!c?.ackAt) return { due: t.at + ACK_WITHIN_MS, what: "to acknowledge" };
  return { due: t.at + RESOLVE_WITHIN_MS, what: "to resolve" };
}

/** Complaints, data requests and listing reports from the public forms, newest work first. */
export function legalTickets(world: World) {
  return Object.values(world.tickets)
    .filter((t): t is Ticket & { type: Kind } => !!t.type)
    .map((t) => ({ t, c: world.cases[t.id], clock: clockOf(t, world.cases[t.id]) }))
    .sort((a, b) => (a.clock && b.clock ? a.clock.due - b.clock.due : a.clock ? -1 : b.clock ? 1 : b.t.at - a.t.at));
}

const shopName = (world: World, id: string | null | undefined) => (id ? (world.shops[id]?.name ?? "A business no longer listed") : null);

/** Who the law's grievance officer is, or a way to name one. */
export function OfficerLine() {
  usePlatform();
  const can = useCan();
  const officer = grievanceLine(false);
  return officer ? <>Grievance officer: {officer}</> : can("platform.company") ? <Link href="/admin/settings#company">Name the grievance officer in Settings</Link> : <>No grievance officer is named yet</>;
}

/** A14: complaints, data requests and listing reports, each with its legal clock. */
/** The way to Breach response, for roles that open it. */
export function BreachButton({ children }: { children: ReactNode }) {
  if (!useCan()("incident.start")) return null;
  return <Link className="btn danger sm" href="/admin/breach" transitionTypes={["nav-forward"]}>{children}</Link>;
}

export function ComplaintsBoard() {
  const { world } = useSnapshot();
  const ready = useReady();
  const now = useNow(15_000);
  const can = useCan();
  const act = useAct();
  const rows = useMemo(() => legalTickets(world), [world]);

  const ack = (t: Ticket) => {
    if (act("case.ack", { ticketId: t.id })) toast(t.contact ? `Acknowledged. A WhatsApp message with ticket ${t.id} goes to the number on it` : "Acknowledged", { tone: "ok" });
  };

  const view = rows.map(({ t, c, clock }) => {
    let next: ReactNode = null;
    if (t.type === "listing") next = <Link className="btn out sm" href="/admin/listing-reports" transitionTypes={["nav-forward"]}>Review listing</Link>;
    else if (!c?.ackAt && t.status !== "RESOLVED" && can("case.ack")) next = <button className="btn signal sm" type="button" onClick={() => ack(t)}>Acknowledge</button>;
    else next = <Link className="btn out sm" href={`/admin/support/${encodeURIComponent(t.id)}`} transitionTypes={["nav-forward"]}>Open ticket</Link>;
    const state = t.status === "RESOLVED" ? "done" : c?.ackAt ? "acked" : "new";
    return { t, c, clock, next, sig: `${state}:${t.status}` };
  });

  const [active, setActive] = useRowNav(view.length, (i) => (document.querySelector(`[data-row="${i}"] td:last-child a, [data-row="${i}"] td:last-child button`) as HTMLElement | null)?.click());

  const live = rows.filter((r) => r.t.status !== "RESOLVED");
  const counts = {
    listing: live.filter((r) => r.t.type === "listing" && r.t.status === "OPEN").length,
    complaints: live.filter((r) => r.t.type === "complaint").length,
    unacked: live.filter((r) => r.t.type !== "listing" && !r.c?.ackAt).length,
    data: live.filter((r) => r.t.type === "data").length,
    deletions: Object.values(world.deletions).filter((d) => now && now - d.at < 30 * 24 * 3_600_000).length
  };

  const kpi = (label: string, value: number, note: string) => (
    <div className="panel" style={{ padding: "12px 14px" }}>
      <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
      <p style={{ fontSize: "28px" }}><Num value={ready ? value : null} /></p>
      <p style={{ fontSize: "12px" }} className="muted">{note}</p>
    </div>
  );

  return (
    <>
      <div className="adm-tiles" style={{ marginTop: "16px" }}>
        {kpi("Listing reports", counts.listing, "Serious ones within 3 hours")}
        {kpi("Complaints", counts.complaints, counts.unacked ? `${counts.unacked} to acknowledge in 24 hours` : "Acknowledge in 24 hours")}
        {kpi("Data requests", counts.data, "Resolve within 15 days")}
        {kpi("Accounts deleted", counts.deletions, "In the last 30 days")}
      </div>
      <div style={{ overflowX: "auto", marginTop: "16px" }}>
        <table className="tbl" style={{ minWidth: "720px" }}>
          <thead><tr><th>Type</th><th>About</th><th>From</th><th>Time left</th><th>Next step</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {view.map((r, i) => (
                <Row key={r.t.id} sig={r.sig} active={i === active} index={i} onClick={() => setActive(i)}>
                  <td><span className={`chip ${TYPE_CHIP[r.t.type as Kind].tone}`}>{TYPE_CHIP[r.t.type as Kind].text}</span></td>
                  <td>
                    {r.t.aboutShop && <b>{shopName(world, r.t.aboutShop)}: </b>}
                    {r.t.subject}
                    <br />
                    <span className="muted" style={{ fontSize: "13px" }}>{r.t.id}, {now ? ago(r.t.at, now) : time(r.t.at)}</span>
                  </td>
                  <td>{r.t.from}</td>
                  <td>
                    {!ready ? null : r.clock ? (
                      <span className="num" style={{ fontSize: "18px", color: r.clock.due < now ? "#c21f1f" : undefined }}>{now ? `${left(r.clock.due - now)} ${r.clock.what}` : ""}</span>
                    ) : r.t.status === "RESOLVED" ? (
                      <span className="chip ok">Resolved</span>
                    ) : (
                      <span className="chip wait">Waiting on the business</span>
                    )}
                  </td>
                  <td>{r.next}</td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
        {ready && !view.length && <p className="muted" style={{ marginTop: "12px" }}>No complaints, data requests or listing reports yet</p>}
      </div>
    </>
  );
}

// ---------- A15 Listing reports ----------
type Report = { t: Ticket; c: Case | undefined; what: string; where: string; hidden: boolean };

export function ListingReportsBoard() {
  const { world } = useSnapshot();
  const ready = useReady();
  const now = useNow(15_000);
  const can = useCan();
  const act = useAct();
  const [confirm, setConfirm] = useState<{ r: Report; mode: "hide" | "restore" } | null>(null);
  const [review, setReview] = useState<Report | null>(null);

  const rows: Report[] = useMemo(
    () =>
      legalTickets(world)
        .filter((x) => x.t.type === "listing")
        .map(({ t, c }) => {
          const item = t.itemId ? world.items[t.itemId] : undefined;
          const shop = shopName(world, t.aboutShop) ?? "A business";
          return { t, c, what: item?.name ?? (t.itemId ? "An item no longer on the menu" : shop), where: item || t.itemId ? `${shop}, item` : `${shop}, profile`, hidden: !!item?.hidden };
        }),
    [world]
  );

  const hide = (r: Report, reason: string) => {
    if (!r.t.itemId || !act("item.hide", { itemId: r.t.itemId, reason })) return;
    if (r.t.status !== "RESOLVED") act("report.close", { ticketId: r.t.id, outcome: "hidden", note: reason });
    toast(`Taken off the menu. ${shopName(world, r.t.aboutShop) ?? "The business"} sees why on its menu`, { tone: "info" });
  };
  const restore = (r: Report) => {
    if (r.t.itemId && act("item.unhide", { itemId: r.t.itemId })) toast(`${r.what} is back on the menu`, { tone: "ok" });
  };
  const keep = (r: Report) => {
    if (act("report.close", { ticketId: r.t.id, outcome: "kept" })) toast("Report closed, the listing stays as it is", { tone: "ok" });
  };
  const askShop = (r: Report) => {
    if (!r.t.aboutShop) return;
    const detail = `A customer reported ${r.where.endsWith("item") ? `${r.what} on your menu` : "your shop's page"}: ${r.t.subject}. ${r.t.detail ?? ""}`.trim().slice(0, 1000);
    if (!act("ticket.notice", { shopId: r.t.aboutShop, subject: `Please check: ${r.t.subject}`.slice(0, 80), detail })) return;
    if (act("report.close", { ticketId: r.t.id, outcome: "asked" })) toast("The business was asked to fix it in Help", { tone: "ok" });
  };

  const actOn = (i: number) => {
    const r = rows[i];
    if (!r) return;
    if (r.hidden && can("item.unhide")) setConfirm({ r, mode: "restore" });
    else setReview(r);
  };
  const [active, setActive] = useRowNav(rows.length, actOn, !confirm && !review);

  const reported = (t: Ticket) => {
    if (!now) return t.from;
    const day = istDay(t.at) === istDay(now) ? `today, ${time(t.at)}` : ago(t.at, now);
    return `${t.from}, ${day}`;
  };

  const state = (r: Report): ReactNode => {
    if (r.t.status === "OPEN") return <span className="chip bad">{now ? `${left((clockOf(r.t, r.c)?.due ?? now) - now)} left` : "Open"}</span>;
    if (r.t.status === "WAITING") return <span className="chip wait">Business asked to fix</span>;
    if (r.c?.outcome === "hidden" || r.hidden) return <span className="chip ok">{r.hidden ? "Off the menu" : "Hidden, since restored"}</span>;
    return <span className="chip">Closed, listing shown</span>;
  };

  return (
    <>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>What</th><th>Reason</th><th>Reported by</th><th>Clock</th><th></th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {rows.map((r, i) => (
                <Row key={r.t.id} sig={`${r.t.status}:${r.hidden}`} active={i === active} index={i} onClick={() => setActive(i)}>
                  <td><b>{r.what}</b><br /><span className="muted" style={{ fontSize: "13px" }}>{r.where}</span></td>
                  <td>{r.t.subject}{r.t.detail && <><br /><span className="muted" style={{ fontSize: "13px" }}>{r.t.detail}</span></>}</td>
                  <td>{ready ? reported(r.t) : ""}</td>
                  <td>{state(r)}</td>
                  <td>
                    {r.hidden && can("item.unhide") ? (
                      <button className="btn out sm" type="button" onClick={() => setConfirm({ r, mode: "restore" })}>Restore</button>
                    ) : r.t.status !== "RESOLVED" && can("report.close") ? (
                      <button className="btn out sm" type="button" onClick={() => setReview(r)}>Review</button>
                    ) : null}
                  </td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
        {ready && !rows.length && <p className="muted" style={{ marginTop: "12px" }}>No listing reports yet</p>}
      </div>
      <Confirm
        open={confirm?.mode === "hide"}
        onClose={() => setConfirm(null)}
        title={`Take ${confirm?.r.what ?? ""} off the menu?`}
        body={<>Customers stop seeing it at once. {shopName(world, confirm?.r.t.aboutShop) ?? "The business"} sees your reason on its menu.</>}
        confirm="Take it off"
        reason={{ label: "Reason shown to the business", initial: confirm?.r.t.subject }}
        onConfirm={(reason) => confirm && hide(confirm.r, reason)}
      />
      <Confirm
        open={confirm?.mode === "restore"}
        onClose={() => setConfirm(null)}
        title={`Put ${confirm?.r.what ?? ""} back on the menu?`}
        body="Customers see it again straight away. Restore only once the business has fixed what was wrong."
        confirm="Restore"
        tone="signal"
        onConfirm={() => confirm && restore(confirm.r)}
      />
      <Sheet open={!!review} onClose={() => setReview(null)} label="Review report" dialog>
        {review && (
          <>
            <p className="d" style={{ fontSize: 26 }}>{review.what}</p>
            <p className="muted" style={{ marginTop: 4, fontSize: 15 }}>{review.where}. {review.t.subject}, reported by {review.t.from}.</p>
            {review.t.detail && <div className="panel" style={{ padding: "12px 14px", marginTop: 12, fontSize: 14 }}>{review.t.detail}</div>}
            <div style={{ display: "grid", gridTemplateColumns: review.t.itemId && !review.hidden ? "1fr 1fr 1fr" : "1fr 1fr", gap: 8, marginTop: 16 }}>
              <button type="button" className="btn out" onClick={() => (keep(review), setReview(null))}>Keep it, close</button>
              {review.t.status === "OPEN" && can("ticket.notice") && (
                <button type="button" className="btn ink" onClick={() => (askShop(review), setReview(null))}>Ask the business</button>
              )}
              {review.t.itemId && !review.hidden && can("item.hide") && (
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    const r = review;
                    setReview(null);
                    window.setTimeout(() => setConfirm({ r, mode: "hide" }), 240);
                  }}
                >
                  Take it off
                </button>
              )}
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

// ---------- A16 Deletions ----------
export function DeletionsBoard() {
  const { world } = useSnapshot();
  const ready = useReady();
  const now = useNow(60_000);
  const jobs: Deletion[] = useMemo(() => Object.values(world.deletions).sort((a, b) => b.at - a.at), [world]);
  const [active, setActive] = useRowNav(jobs.length, () => undefined);

  return (
    <>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "720px" }}>
          <thead><tr><th>Who</th><th>Kind</th><th>When</th><th>What happened</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {jobs.map((d, i) => (
                <Row key={d.id} sig="done" active={i === active} index={i} onClick={() => setActive(i)}>
                  <td>{d.who}</td>
                  <td>Customer account</td>
                  <td>{now ? ago(d.at, now) : time(d.at)}</td>
                  <td>{d.what}</td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
        {ready && !jobs.length && <p className="muted" style={{ marginTop: "12px" }}>No accounts deleted yet</p>}
      </div>
      <p className="hint" style={{ marginTop: 8 }}>Customers delete their own account from the app after a new sign-in code, and businesses close with support</p>
    </>
  );
}
