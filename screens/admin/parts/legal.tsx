"use client";

import Link from "next/link";
import { useState } from "react";
import { Sheet, toast } from "@/ui/vm";
import { useNow } from "@/features/sync/react";
import { time } from "@/features/sync/format";
import { istDay } from "@/features/sync/model";
import { COMPLAINTS, HOUR, MIN, REPORT_HOURS, REPORTS, type Complaint, type DeletionJob, type ListingReport } from "./data";
import { Confirm, left, Num, Row, Rows, useRowNav } from "./kit";
import { useReady } from "./live";
import { audit, update, useAdmin } from "./store";

const TYPE_CHIP: Record<Complaint["type"], { text: string; tone: string }> = {
  listing: { text: "Listing report", tone: "bad" },
  complaint: { text: "Complaint", tone: "wait" },
  data: { text: "Data request", tone: "new" }
};

/** A14: complaints and data requests, each with its legal clock. */
export function ComplaintsBoard() {
  const admin = useAdmin();
  const ready = useReady();
  const now = useNow(15_000);
  const [busy, setBusy] = useState<string | null>(null);
  const r1 = admin.reports.r1;

  const ack = (c: Complaint) => {
    update((s) => ({ ...s, complaints: { ...s.complaints, [c.id]: { ...s.complaints[c.id], ackAt: Date.now() } } }));
    audit("Acknowledged complaint", `${c.shop}: ${c.from.split("ticket ")[1] ?? c.about}`, "complaint");
    toast(`Acknowledged. ${c.from.split(",")[0]} gets a WhatsApp message with the ticket number.`, { tone: "ok" });
  };
  const prepare = (c: Complaint) => {
    setBusy(c.id);
    window.setTimeout(() => {
      update((s) => ({ ...s, complaints: { ...s.complaints, [c.id]: { ...s.complaints[c.id], exportAt: Date.now() } } }));
      audit("Prepared data export", c.about, "data");
      toast("Export ready and sent to the customer's verified email. The link works for 7 days.", { tone: "ok", ms: 4200 });
      setBusy(null);
    }, 1200);
  };

  const rows = COMPLAINTS.map((c) => {
    const at = admin.base - c.ago * MIN;
    const st = admin.complaints[c.id] ?? {};
    const acked = c.acked || !!st.ackAt;
    let clock: React.ReactNode = null;
    let next: React.ReactNode = null;
    let sig = "";
    if (c.type === "listing") {
      const open = r1?.state === "open";
      sig = open ? "open" : "done";
      clock = open ? <span className="num" style={{ fontSize: "18px", color: "#c21f1f" }}>{now ? left((r1?.at ?? at) + REPORT_HOURS * HOUR - now) : ""}</span> : <span className="chip ok">Handled</span>;
      next = <Link className="btn out sm" href="/admin/listing-reports" transitionTypes={["nav-forward"]}>Review listing</Link>;
    } else if (c.type === "complaint") {
      sig = acked ? "acked" : "new";
      clock = <span className="num" style={{ fontSize: "18px" }}>{now ? (acked ? `${left(at + 30 * 24 * HOUR - now)} to resolve` : `${left(at + c.clock * HOUR - now)} to acknowledge`) : ""}</span>;
      next = acked ? (
        <Link className="btn out sm" href={c.href ?? "/admin/support"} transitionTypes={["nav-forward"]}>Open ticket</Link>
      ) : (
        <button className="btn signal sm" type="button" onClick={() => ack(c)}>Acknowledge</button>
      );
    } else if (c.done || st.exportAt) {
      sig = "done";
      clock = <span className="chip ok">{c.done ? "Done automatically" : "Export sent"}</span>;
    } else {
      sig = busy === c.id ? "busy" : "open";
      clock = <span className="num" style={{ fontSize: "18px" }}>{now ? left(at + c.clock * HOUR - now) : ""}</span>;
      next = <button className={`btn out sm${busy === c.id ? " busy" : ""}`} type="button" onClick={() => prepare(c)}>Prepare export</button>;
    }
    return { c, clock, next, sig, acked };
  });

  const open = (i: number) => {
    const r = rows[i];
    if (!r) return;
    (document.querySelector(`[data-row="${i}"] td:last-child a, [data-row="${i}"] td:last-child button`) as HTMLElement | null)?.click();
  };
  const [active, setActive] = useRowNav(rows.length, open);

  const counts = {
    listing: REPORTS.filter((r) => admin.reports[r.id]?.state === "open").length,
    complaints: rows.filter((r) => r.c.type === "complaint").length,
    unacked: rows.filter((r) => r.c.type === "complaint" && !r.acked).length,
    data: rows.filter((r) => r.c.type === "data" && r.sig !== "done").length,
    deletions: admin.deletions.filter((d) => d.state === "waiting" || d.state === "unconfirmed").length
  };

  const kpi = (label: string, value: number, note: string) => (
    <div className="panel" style={{ flex: "1 1 160px", padding: "12px 14px" }}>
      <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
      <p style={{ fontSize: "28px" }}><Num value={ready ? value : null} /></p>
      <p style={{ fontSize: "12px" }} className="muted">{note}</p>
    </div>
  );

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {kpi("Listing reports", counts.listing, "Act within 3 hours")}
        {kpi("Complaints", counts.complaints, counts.unacked ? `${counts.unacked} to acknowledge in 48 hours` : "Acknowledge in 48 hours")}
        {kpi("Data requests", counts.data, "Answer within 90 days")}
        {kpi("Deletions running", counts.deletions, "Tax records kept 8 years")}
      </div>
      <div style={{ overflowX: "auto", marginTop: "16px" }}>
        <table className="tbl" style={{ minWidth: "720px" }}>
          <thead><tr><th>Type</th><th>About</th><th>From</th><th>Time left</th><th>Next step</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {rows.map((r, i) => (
                <Row key={r.c.id} sig={r.sig} active={i === active} index={i} onClick={() => setActive(i)}>
                  <td><span className={`chip ${TYPE_CHIP[r.c.type].tone}`}>{TYPE_CHIP[r.c.type].text}</span></td>
                  <td>{r.c.type === "data" ? r.c.about : <><b>{r.c.shop}</b>: {r.c.about}</>}</td>
                  <td>{r.c.from}</td>
                  <td>{ready ? r.clock : null}</td>
                  <td>{r.next}</td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
      </div>
    </>
  );
}

// ---------- A15 Listing reports ----------
export function ListingReportsBoard() {
  const admin = useAdmin();
  const ready = useReady();
  const now = useNow(15_000);
  const [confirm, setConfirm] = useState<{ r: ListingReport; mode: "hide" | "restore" } | null>(null);
  const [review, setReview] = useState<ListingReport | null>(null);

  const setState = (r: ListingReport, state: "open" | "asked" | "hidden" | "kept", reason?: string) =>
    update((s) => ({ ...s, reports: { ...s.reports, [r.id]: { ...s.reports[r.id], state, reason } } }));

  const hide = (r: ListingReport, reason: string) => {
    setState(r, "hidden", reason);
    audit("Hid item", `${r.where.split(",")[0]}: ${r.what}`, "listing");
    toast(`Hidden from customers. ${r.shop} was told why.`, { tone: "info" });
  };
  const restore = (r: ListingReport) => {
    setState(r, "kept");
    audit("Restored listing", `${r.where.split(",")[0]}: ${r.what}`, "listing");
    toast(`${r.what} is visible to customers again.`, { tone: "ok" });
  };
  const keep = (r: ListingReport) => {
    setState(r, "kept");
    audit("Closed report, no change", `${r.where.split(",")[0]}: ${r.what}`, "listing");
    toast("Report closed. The listing stays as it is.", { tone: "ok" });
  };

  const rows = REPORTS.map((r) => ({ r, st: admin.reports[r.id] ?? { state: r.state, at: admin.base - r.ago * MIN } }));
  const act = (i: number) => {
    const { r, st } = rows[i] ?? {};
    if (!r || !st) return;
    if (st.state === "open") setConfirm({ r, mode: "hide" });
    else if (st.state === "hidden") setConfirm({ r, mode: "restore" });
    else setReview(r);
  };
  const [active, setActive] = useRowNav(rows.length, act, !confirm && !review);

  const reported = (by: string, at: number) => {
    if (!now) return by;
    const day = istDay(at) === istDay(now) ? "today" : "yesterday";
    return by === "Customer" && day === "today" ? `${by}, ${time(at)}` : `${by}, ${day}`;
  };

  return (
    <>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>What</th><th>Reason</th><th>Reported by</th><th>Clock</th><th></th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {rows.map(({ r, st }, i) => (
                <Row key={r.id} sig={st.state} active={i === active} index={i} onClick={() => setActive(i)}>
                  <td><b>{r.what}</b><br /><span className="muted" style={{ fontSize: "13px" }}>{r.where}</span></td>
                  <td>{r.reason}</td>
                  <td>{ready ? reported(r.by, st.at) : ""}</td>
                  <td>
                    {st.state === "open" ? (
                      <span className="chip bad">{now ? `${left(st.at + REPORT_HOURS * HOUR - now)} left` : "3 h clock"}</span>
                    ) : st.state === "asked" ? (
                      <span className="chip wait">Shop asked to fix</span>
                    ) : st.state === "hidden" ? (
                      <span className="chip ok">Hidden</span>
                    ) : (
                      <span className="chip">Closed, listing shown</span>
                    )}
                  </td>
                  <td>
                    {st.state === "open" ? (
                      <button className="btn danger sm" type="button" onClick={() => setConfirm({ r, mode: "hide" })}>Hide item</button>
                    ) : st.state === "hidden" ? (
                      <button className="btn out sm" type="button" onClick={() => setConfirm({ r, mode: "restore" })}>Restore</button>
                    ) : (
                      <button className="btn out sm" type="button" onClick={() => setReview(r)}>Review</button>
                    )}
                  </td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
      </div>
      <Confirm
        open={confirm?.mode === "hide"}
        onClose={() => setConfirm(null)}
        title={`Hide ${confirm?.r.what ?? ""}?`}
        body={<>Customers stop seeing it at once. {confirm?.r.shop} gets a message with your reason and can fix it and ask to restore.</>}
        confirm="Hide item"
        reason={{ label: "Reason shown to the shop", initial: confirm?.r.reason }}
        onConfirm={(reason) => confirm && hide(confirm.r, reason)}
      />
      <Confirm
        open={confirm?.mode === "restore"}
        onClose={() => setConfirm(null)}
        title={`Restore ${confirm?.r.what ?? ""}?`}
        body="Customers see it again straight away. Restore only once the shop has fixed what was wrong."
        confirm="Restore"
        tone="signal"
        onConfirm={() => confirm && restore(confirm.r)}
      />
      <Sheet open={!!review} onClose={() => setReview(null)} label="Review report" dialog>
        {review && (
          <>
            <p className="d" style={{ fontSize: 26 }}>{review.what}</p>
            <p className="muted" style={{ marginTop: 4, fontSize: 15 }}>{review.where}. {review.reason}, reported by {review.by.toLowerCase()}.</p>
            <div className="panel" style={{ padding: "12px 14px", marginTop: 12, fontSize: 14 }}>
              {admin.reports[review.id]?.state === "asked" ? "We asked the shop to fix it. If it isn't fixed, hide it." : "This report is closed. Hide the listing if it comes back."}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
              <button
                type="button"
                className="btn out"
                onClick={() => {
                  keep(review);
                  setReview(null);
                }}
              >
                Keep it, close
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  const r = review;
                  setReview(null);
                  window.setTimeout(() => setConfirm({ r, mode: "hide" }), 240);
                }}
              >
                Hide it
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

// ---------- A16 Deletions ----------
const DEL_CHIP: Record<DeletionJob["state"], { text: string; tone: string }> = {
  done: { text: "Done", tone: "ok" },
  waiting: { text: "Waiting", tone: "wait" },
  unconfirmed: { text: "Not confirmed", tone: "new" },
  cancelled: { text: "Cancelled", tone: "" }
};

export function DeletionsBoard() {
  const admin = useAdmin();
  const ready = useReady();
  const jobs = admin.deletions;
  const [open, setOpen] = useState<DeletionJob | null>(null);
  const [confirm, setConfirm] = useState<DeletionJob | null>(null);
  const [active, setActive] = useRowNav(jobs.length, (i) => jobs[i] && setOpen(jobs[i]), !open && !confirm);

  const setJob = (job: DeletionJob, patch: Partial<DeletionJob>) => update((s) => ({ ...s, deletions: s.deletions.map((d) => (d.id === job.id ? { ...d, ...patch } : d)) }));
  const current = open ? (jobs.find((j) => j.id === open.id) ?? open) : null;

  return (
    <>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>Who</th><th>Kind</th><th>Asked</th><th>What happens</th><th>State</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {jobs.map((d, i) => (
                <Row key={d.id} sig={d.state} active={i === active} index={i} style={{ cursor: "pointer" }} onClick={() => { setActive(i); setOpen(d); }}>
                  <td>{d.who}</td>
                  <td>{d.kind}</td>
                  <td>{d.asked}</td>
                  <td>{d.what}</td>
                  <td><span className={`chip ${DEL_CHIP[d.state].tone}`}>{DEL_CHIP[d.state].text}</span></td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
      </div>
      <p className="hint" style={{ marginTop: 8 }}>Open a job to run it now, cancel it, or send the confirmation again.</p>
      <Sheet open={!!current} onClose={() => setOpen(null)} label="Deletion job" dialog>
        {current && (
          <>
            <p className="d" style={{ fontSize: 26 }}>{current.who}</p>
            <p className="muted" style={{ fontSize: 15, marginTop: 4 }}>{current.kind} deletion, asked {current.asked}. {current.what}.</p>
            <p style={{ marginTop: 10 }}><span className={`chip ${DEL_CHIP[current.state].tone}`}>{DEL_CHIP[current.state].text}</span></p>
            {current.state === "waiting" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
                <button type="button" className="btn out" onClick={() => {
                  setJob(current, { state: "cancelled", what: "Cancelled by Admin; the shop keeps its data" });
                  audit("Cancelled deletion", current.who, "data");
                  toast(`Deletion cancelled. ${current.who} keeps its data.`, { tone: "ok" });
                  setOpen(null);
                }}>Cancel deletion</button>
                <button type="button" className="btn danger" onClick={() => { setConfirm(current); setOpen(null); }}>Delete now</button>
              </div>
            )}
            {current.state === "unconfirmed" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
                <button type="button" className="btn out" onClick={() => {
                  setJob(current, { state: "cancelled", what: "Not confirmed; request closed" });
                  audit("Closed deletion request", current.who, "data");
                  toast("Request closed. Nothing was deleted.", { tone: "ok" });
                  setOpen(null);
                }}>Close request</button>
                <button type="button" className="btn ink" onClick={() => {
                  audit("Sent deletion OTP again", current.who, "data");
                  toast("A new OTP went to the customer's phone. It works for 10 minutes.", { tone: "ok" });
                }}>Send OTP again</button>
              </div>
            )}
            {(current.state === "done" || current.state === "cancelled") && <p className="hint" style={{ marginTop: 12 }}>Nothing left to do. The log keeps the record.</p>}
            <button type="button" className="btn ghost" style={{ width: "100%", marginTop: 10 }} onClick={() => setOpen(null)}>Close</button>
          </>
        )}
      </Sheet>
      <Confirm
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={`Delete ${confirm?.who ?? ""} now?`}
        body="This skips the rest of the 30-day undo window. Shop data, menu and customers go for good; bills and credit notes stay for GST law."
        confirm="Delete now"
        reason={{ label: "Reason", placeholder: "For example: owner asked in writing to delete today" }}
        onConfirm={(reason) => {
          if (!confirm) return;
          setJob(confirm, { state: "done", what: "Deleted early on request; bills kept for GST" });
          audit("Deleted shop data early", `${confirm.who}: ${reason}`, "data");
          toast(`${confirm.who} deleted. Bills stay for GST.`, { tone: "info" });
        }}
      />
    </>
  );
}
