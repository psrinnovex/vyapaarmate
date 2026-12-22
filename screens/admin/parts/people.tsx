"use client";

import { useMemo, useRef, useState } from "react";
import { Icon, Inp, Seg, Sheet, toast } from "@/ui/vm";
import { useNow, useSnapshot } from "@/features/sync/react";
import { ago, time } from "@/features/sync/format";
import { TEAM_ROLE_CAN, TEAM_ROLES, teamEmailPattern, TEAM_EMAIL_DOMAIN, type AuditEntry, type AuditKind, type Teammate, type TeamRole } from "@/features/team";
import { useCan } from "./can";
import { Chip, ChoiceSheet, Confirm, dm, downloadCsv, Row, Rows, useRowNav } from "./kit";
import { adminCall, auditExport, useAuditLog, useTeam } from "./team-live";

const SEG = {
  style: { display: "flex", padding: 4, background: "#f2f4f0", borderRadius: 10, marginTop: 6, fontSize: 15 },
  onStyle: { flex: 1, textAlign: "center", padding: "8px 6px", borderRadius: 7, fontWeight: 600, background: "#fff" },
  offStyle: { flex: 1, textAlign: "center", padding: "8px 6px", borderRadius: 7, fontWeight: 600, color: "#5b6259", background: "transparent" }
} as const;

// ---------- A13 Support team ----------
function InviteForm({ team, onDone }: { team: Teammate[]; onDone: (sent: boolean) => void }) {
  const [form, setForm] = useState({ name: "", email: "", langs: "English" });
  const [role, setRole] = useState(0);
  const [errors, setErrors] = useState<{ name?: string; email?: string; send?: string }>({});
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const check = (f: "name" | "email", v: string) => {
    if (f === "name") return v.trim().length < 2 ? "Add their name." : undefined;
    const e = v.trim().toLowerCase();
    if (!teamEmailPattern.test(e)) return `Use their @${TEAM_EMAIL_DOMAIN} work email.`;
    return team.some((m) => m.email === e) ? "This person is already on the team." : undefined;
  };
  const send = async () => {
    const next = { name: check("name", form.name), email: check("email", form.email) };
    setErrors(next);
    if (next.name) return nameRef.current?.focus();
    if (next.email) return emailRef.current?.focus();
    if (busy) return;
    setBusy(true);
    try {
      const email = form.email.trim().toLowerCase();
      await adminCall("/api/v2/admin/team", "POST", { name: form.name.trim(), email, role: TEAM_ROLES[role], languages: form.langs.trim() });
      toast(`Invite sent to ${email}. They choose a password, then set up the authenticator app`, { tone: "ok", ms: 4200 });
      onDone(true);
    } catch (e) {
      setErrors({ send: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const field = (f: "name" | "email", label: string, ref: React.RefObject<HTMLInputElement | null>, extra: object) => (
    <label className="lbl" style={{ marginTop: 14 }}>
      {label}
      <Inp
        ref={ref as React.Ref<HTMLInputElement>}
        value={form[f]}
        invalid={!!errors[f]}
        onChange={(e) => {
          setForm({ ...form, [f]: e.target.value });
          if (errors[f]) setErrors({ ...errors, [f]: undefined });
        }}
        onBlur={() => form[f] && setErrors((x) => ({ ...x, [f]: check(f, form[f]) }))}
        style={{ height: 48 }}
        {...extra}
      />
      {errors[f] && <p className="field-error" role="alert">{errors[f]}</p>}
    </label>
  );
  return (
    <div data-form>
      <p className="d" style={{ fontSize: 26 }}>Invite teammate</p>
      {field("name", "Name", nameRef, { autoComplete: "off", "data-autofocus": true })}
      {field("email", "Work email", emailRef, { type: "email", inputMode: "email", placeholder: `name@${TEAM_EMAIL_DOMAIN}` })}
      <label className="lbl" style={{ marginTop: 14 }}>
        Languages
        <Inp value={form.langs} onChange={(e) => setForm({ ...form, langs: e.target.value })} style={{ height: 48 }} />
      </label>
      <p className="lbl" style={{ marginTop: 14 }}>Role</p>
      <Seg index={role} onChange={setRole} label="Role" items={TEAM_ROLES} {...SEG} />
      <p className="hint" style={{ marginTop: 8 }}>{TEAM_ROLE_CAN[TEAM_ROLES[role]]}</p>
      {errors.send && <p className="field-error" role="alert" style={{ marginTop: 10 }}>{errors.send}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 18 }}>
        <button type="button" className="btn out" onClick={() => onDone(false)}>Cancel</button>
        <button type="button" className={`btn signal${busy ? " busy" : ""}`} data-submit onClick={send} aria-busy={busy}>Send invite</button>
      </div>
    </div>
  );
}

function nowOf(p: Teammate, now: number) {
  if (p.state === "invited") return { text: "Invited", tone: "new" };
  if (p.lastSeen && now && now - p.lastSeen < 10 * 60_000) return { text: "Active now", tone: "ok" };
  return { text: p.lastSeen ? `Seen ${ago(p.lastSeen, now)}` : "Not signed in yet", tone: "" };
}

export function TeamBoard() {
  const { team, error, reload } = useTeam();
  const { world } = useSnapshot();
  const now = useNow(30_000);
  const can = useCan();
  const list = useMemo(() => team ?? [], [team]);
  const ready = !!team;
  const [inviting, setInviting] = useState(false);
  const [person, setPerson] = useState<string | null>(null);
  const [role, setRole] = useState(0);
  const [confirm, setConfirm] = useState<"role" | "remove" | null>(null);
  const openFor = (i: number) => {
    const m = list[i];
    if (!m) return;
    setRole(TEAM_ROLES.indexOf(m.role));
    setPerson(m.id);
  };
  const [active, setActive] = useRowNav(list.length, openFor, !inviting && !person && !confirm);
  const m = list.find((x) => x.id === person) ?? null;
  const load = useMemo(() => {
    const open: Record<string, number> = {};
    for (const c of Object.values(world.cases)) if (c.assignee && world.tickets[c.id] && world.tickets[c.id].status !== "RESOLVED") open[c.assignee] = (open[c.assignee] ?? 0) + 1;
    return (id: string) => open[id] ?? 0;
  }, [world]);
  const admin = can("team.invite");

  const run = async (what: () => Promise<unknown>, done: string) => {
    try {
      await what();
      toast(done, { tone: "ok" });
      reload();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Support team</h1>
        {admin && <button className="btn ink sm" type="button" onClick={() => setInviting(true)}><Icon name="plus" size={18} />Invite teammate</button>}
      </div>
      {error && !team && <p className="field-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "860px" }}>
          <thead><tr><th>Person</th><th>Role</th><th>Languages</th><th>Now</th><th>Open tickets</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {list.map((p, i) => {
                const state = nowOf(p, now);
                return (
                  <Row key={p.id} sig={`${p.role}|${p.state}|${load(p.id)}`} active={i === active} index={i} style={{ cursor: "pointer" }} onClick={() => { setActive(i); openFor(i); }}>
                    <td><b>{p.name}</b>{p.you && <span className="muted"> (you)</span>}<br /><span className="muted" style={{ fontSize: "13px" }}>{p.email}</span></td>
                    <td>{p.role}</td>
                    <td>{p.languages || "Not given"}</td>
                    <td><span className={`chip ${state.tone}`}>{state.text}</span></td>
                    <td>{load(p.id)}</td>
                  </Row>
                );
              })}
            </Rows>
          </tbody>
        </table>
      </div>
      <Sheet open={inviting} onClose={() => setInviting(false)} label="Invite teammate" dialog>
        {inviting && <InviteForm team={list} onDone={(sent) => (setInviting(false), sent && reload())} />}
      </Sheet>
      <Sheet open={!!m && !confirm} onClose={() => setPerson(null)} label={m?.name ?? "Teammate"} dialog>
        {m && (
          <>
            <p className="d" style={{ fontSize: 26 }}>{m.name}</p>
            <p className="muted" style={{ fontSize: 15, marginTop: 4 }}>{m.email}{m.languages ? `. ${m.languages}` : ""}. {load(m.id)} open tickets.</p>
            {admin && !m.you ? (
              <>
                <p className="lbl" style={{ marginTop: 16 }}>Role</p>
                <Seg index={role} onChange={setRole} label="Role" items={TEAM_ROLES} {...SEG} />
                <p className="hint" style={{ marginTop: 8 }}>{TEAM_ROLES[role]}: {TEAM_ROLE_CAN[TEAM_ROLES[role]].toLowerCase()}</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
                  <button type="button" className="btn danger" onClick={() => setConfirm("remove")}>Remove from team</button>
                  <button type="button" className="btn signal" disabled={TEAM_ROLES[role] === m.role} onClick={() => setConfirm("role")}>Save role</button>
                </div>
                {m.state === "invited" && (
                  <button type="button" className="btn out" style={{ width: "100%", marginTop: 8 }} onClick={() => run(() => adminCall(`/api/v2/admin/team/${m.id}`, "PATCH", { resend: true }), `A new invite went to ${m.email}`)}>
                    Send the invite again
                  </button>
                )}
              </>
            ) : (
              <p className="hint" style={{ marginTop: 12 }}>{m.role}: {TEAM_ROLE_CAN[m.role].toLowerCase()}. {m.you ? "Another Admin changes your own role" : "Only an Admin changes roles"}</p>
            )}
          </>
        )}
      </Sheet>
      <Confirm
        open={confirm === "role" && !!m}
        onClose={() => setConfirm(null)}
        title={`Make ${m?.name ?? ""} ${TEAM_ROLES[role]}?`}
        body={<>They get the new permissions at their next action. The change goes in the audit log.</>}
        confirm="Change role"
        tone="ink"
        onConfirm={() => {
          if (!m) return;
          const to: TeamRole = TEAM_ROLES[role];
          void run(() => adminCall(`/api/v2/admin/team/${m.id}`, "PATCH", { role: to }), `${m.name} is now ${to}`);
          setPerson(null);
        }}
      />
      <Confirm
        open={confirm === "remove" && !!m}
        onClose={() => setConfirm(null)}
        title={`Remove ${m?.name ?? ""} from the team?`}
        body="They are signed out on every device and can't sign in again. Their open tickets go back to the inbox."
        confirm="Remove"
        reason={{ label: "Reason", placeholder: "For example: left the company" }}
        onConfirm={(reason) => {
          if (!m) return;
          void run(() => adminCall(`/api/v2/admin/team/${m.id}`, "DELETE", { reason }), `${m.name} removed and signed out`);
          setPerson(null);
        }}
      />
    </>
  );
}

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
