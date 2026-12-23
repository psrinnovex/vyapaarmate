"use client";

import { useMemo, useState } from "react";
import { Icon, Inp, Sheet, toast } from "@/ui/vm";
import { useNow } from "@/features/sync/react";
import { time } from "@/features/sync/format";
import type { AuditEntry, AuditKind } from "@/features/team";
import { Chip, ChoiceSheet, dm, downloadCsv, Row, Rows, useRowNav } from "./kit";
import { auditExport, useAuditLog } from "./team-live";

// ---------- A17 Audit log ----------
const KIND_LABEL: Record<AuditKind, string> = {
  shop: "Shops",
  approval: "Approvals",
  ticket: "Tickets",
  coupon: "Coupons",
  team: "Team",
  "sign-in": "Sign-ins",
  listing: "Listings",
  complaint: "Complaints",
  data: "Data requests",
  settings: "Settings",
  incident: "Incidents",
  template: "Templates",
  export: "Exports",
  document: "Documents",
  billing: "Payments"
};
const RANGE_DAYS = { today: 1, week: 7, all: 366 } as const;

export function AuditBoard() {
  const now = useNow(60_000);
  const [q, setQ] = useState("");
  const [range, setRange] = useState<keyof typeof RANGE_DAYS>("today");
  const { entries, error } = useAuditLog(RANGE_DAYS[range]);
  const [who, setWho] = useState("all");
  const [kind, setKind] = useState("all");
  const [shop, setShop] = useState("all");
  const [pick, setPick] = useState<"range" | "who" | "kind" | "shop" | null>(null);
  const [entry, setEntry] = useState<AuditEntry | null>(null);
  const ready = !!entries;
  const all = useMemo(() => entries ?? [], [entries]);

  const people = [...new Set(all.map((a) => a.who))].sort();
  const kinds = [...new Set(all.map((a) => a.kind))].sort();
  const shops = [...new Set(all.filter((a) => a.shopId).map((a) => a.on))].sort();
  const needle = q.trim().toLowerCase();
  // Today is the day in India, not the last 24 hours.
  const day = (at: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(at);
  const rows = all
    .filter((a) => range !== "today" || !now || day(a.at) === day(now))
    .filter((a) => who === "all" || a.who === who)
    .filter((a) => kind === "all" || a.kind === kind)
    .filter((a) => shop === "all" || (a.shopId && a.on === shop))
    .filter((a) => !needle || `${a.who} ${a.did} ${a.on}`.toLowerCase().includes(needle));
  const [active, setActive] = useRowNav(rows.length, (i) => rows[i] && setEntry(rows[i]), !pick && !entry);

  const exportCsv = () => {
    downloadCsv("vyapaarmate-audit-log.csv", [["When", "Who", "Did", "On", "From"], ...rows.map((a) => [new Date(a.at).toISOString(), a.who, a.did, a.on, a.from])]);
    auditExport(`the audit log, ${rows.length} entries`);
    toast(`Exported ${rows.length} entries. The export itself is now in the log`, { tone: "ok" });
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Audit log</h1>
        <Inp value={q} onChange={(e) => setQ(e.target.value)} placeholder="Person, shop or ticket" type="search" aria-label="Person, shop or ticket" title="Search (/)" style={{ width: "280px", maxWidth: "100%", gap: "8px", background: "#f2f4f0", borderColor: "#f2f4f0" }} pre={<Icon name="search" size={18} />} />
        <button className="btn out sm" type="button" onClick={exportCsv} disabled={!rows.length}><Icon name="download" size={18} />Export</button>
      </div>
      <div role="toolbar" aria-label="Filter the log" style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        <Chip on onClick={() => setPick("range")}>{range === "today" ? "Today" : range === "week" ? "Last 7 days" : "Last year"}</Chip>
        <Chip on={who !== "all"} onClick={() => setPick("who")}>{who === "all" ? "Anyone" : who}</Chip>
        <Chip on={kind !== "all"} onClick={() => setPick("kind")}>{kind === "all" ? "Any action" : KIND_LABEL[kind as AuditKind]}</Chip>
        <Chip on={shop !== "all"} onClick={() => setPick("shop")}>{shop === "all" ? "Any shop" : shop}</Chip>
      </div>
      {error && !entries && <p className="field-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>When</th><th>Who</th><th>Did</th><th>On</th><th>From</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {rows.slice(0, 200).map((a, i) => (
                <Row key={a.id} sig={a.id} active={i === active} index={i} style={{ cursor: "pointer" }} onClick={() => { setActive(i); setEntry(a); }}>
                  <td style={{ whiteSpace: "nowrap" }}>{dm(a.at)}, {time(a.at)}</td>
                  <td><b>{a.who}</b></td>
                  <td>{a.did}</td>
                  <td>{a.on}</td>
                  <td>{a.from}</td>
                </Row>
              ))}
            </Rows>
            {ready && !rows.length && <tr><td colSpan={5} className="muted">No entries match. Widen the dates or clear a filter.</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > 200 && <p className="hint" style={{ marginTop: 8 }}>Showing the newest 200 of {rows.length}; search or filter to find older ones, or export them all</p>}
      <ChoiceSheet open={pick === "range"} onClose={() => setPick(null)} title="When" value={range} onPick={setRange} options={[{ value: "today", label: "Today" }, { value: "week", label: "Last 7 days" }, { value: "all", label: "Last year" }]} />
      <ChoiceSheet open={pick === "who"} onClose={() => setPick(null)} title="Who" value={who} onPick={setWho} options={[{ value: "all", label: "Anyone" }, ...people.map((p) => ({ value: p, label: p }))]} />
      <ChoiceSheet open={pick === "kind"} onClose={() => setPick(null)} title="Action" value={kind} onPick={setKind} options={[{ value: "all", label: "Any action" }, ...kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))]} />
      <ChoiceSheet open={pick === "shop"} onClose={() => setPick(null)} title="Shop" value={shop} onPick={setShop} options={[{ value: "all", label: "Any shop" }, ...shops.map((s) => ({ value: s, label: s }))]} />
      <Sheet open={!!entry} onClose={() => setEntry(null)} label="Audit entry" dialog>
        {entry && (
          <>
            <p className="d" style={{ fontSize: 26 }}>{entry.did}</p>
            <div style={{ marginTop: 10, fontSize: 15 }}>
              {[["On", entry.on], ["Who", entry.who], ["When", `${dm(entry.at)}, ${time(entry.at)}`], ["From", entry.from], ["Kind", KIND_LABEL[entry.kind]]].map(([k, v]) => (
                <p key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0" }}><span className="muted">{k}</span><span style={{ textAlign: "right" }}>{v}</span></p>
              ))}
            </div>
            <p className="hint" style={{ marginTop: 8 }}>Entries can&apos;t be edited or deleted</p>
            <button type="button" className="btn out" style={{ width: "100%", marginTop: 14 }} onClick={() => setEntry(null)}>Close</button>
          </>
        )}
      </Sheet>
    </>
  );
}
