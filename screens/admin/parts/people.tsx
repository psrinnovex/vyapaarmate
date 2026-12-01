"use client";

import { useMemo, useRef, useState } from "react";
import { Icon, Inp, Seg, Sheet, toast } from "@/ui/vm";
import { useNow, useSnapshot } from "@/features/sync/react";
import { time } from "@/features/sync/format";
import { DAY, ROLES, type Member, type RoleKey } from "./data";
import { Chip, ChoiceSheet, Confirm, dm, downloadCsv, Row, Rows, useRowNav } from "./kit";
import { useReady, useTickets } from "./live";
import { audit, newId, update, useAdmin, type AuditEntry, type AuditKind } from "./store";

// ---------- A13 Support team ----------
function InviteForm({ onDone }: { onDone: () => void }) {
  const admin = useAdmin();
  const [form, setForm] = useState({ name: "", email: "", langs: "English" });
  const [role, setRole] = useState(0);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const check = (f: "name" | "email", v: string) => {
    if (f === "name") return v.trim().length < 2 ? "Add their name." : undefined;
    const e = v.trim().toLowerCase();
    if (!/^[a-z0-9._%+-]+@pshrinnovex\.in$/.test(e)) return "Use their @pshrinnovex.in work email.";
    return admin.team.some((m) => m.email === e) ? "This person is already on the team." : undefined;
  };
  const send = () => {
    const next = { name: check("name", form.name), email: check("email", form.email) };
    setErrors(next);
    if (next.name) return nameRef.current?.focus();
    if (next.email) return emailRef.current?.focus();
    const m: Member = { id: newId(), name: form.name.trim(), email: form.email.trim().toLowerCase(), role: ROLES[role], langs: form.langs.trim() || "English", now: { text: "Invited", tone: "new" } };
    update((s) => ({ ...s, team: [...s.team, m] }));
    audit("Invited teammate", `${m.name}, ${m.role}`, "team");
    toast(`Invite sent to ${m.email}. They set up the authenticator app before their first sign-in.`, { tone: "ok", ms: 4200 });
    onDone();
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
      {field("email", "Work email", emailRef, { type: "email", inputMode: "email", placeholder: "name@pshrinnovex.in" })}
      <label className="lbl" style={{ marginTop: 14 }}>
        Languages
        <Inp value={form.langs} onChange={(e) => setForm({ ...form, langs: e.target.value })} style={{ height: 48 }} />
      </label>
      <p className="lbl" style={{ marginTop: 14 }}>Role</p>
      <Seg
        index={role}
        onChange={setRole}
        label="Role"
        items={ROLES}
        style={{ display: "flex", padding: 4, background: "#f2f4f0", borderRadius: 10, marginTop: 6, fontSize: 15 }}
        onStyle={{ flex: 1, textAlign: "center", padding: "8px 6px", borderRadius: 7, fontWeight: 700, background: "#fff" }}
        offStyle={{ flex: 1, textAlign: "center", padding: "8px 6px", borderRadius: 7, fontWeight: 600, color: "#5b6259", background: "transparent" }}
      />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 18 }}>
        <button type="button" className="btn out" onClick={onDone}>Cancel</button>
        <button type="button" className="btn signal" data-submit onClick={send}>Send invite</button>
      </div>
    </div>
  );
}

export function TeamBoard() {
  const admin = useAdmin();
  const ready = useReady();
  const tickets = useTickets();
  const team = admin.team;
  const [inviting, setInviting] = useState(false);
  const [person, setPerson] = useState<string | null>(null);
  const [role, setRole] = useState(0);
  const [confirm, setConfirm] = useState<"role" | "remove" | null>(null);
  const openFor = (i: number) => {
    const m = team[i];
    if (!m) return;
    setRole(ROLES.indexOf(m.role));
    setPerson(m.id);
  };
  const [active, setActive] = useRowNav(team.length, openFor, !inviting && !person && !confirm);
  const m = team.find((x) => x.id === person) ?? null;
  const load = (name: string) => tickets.filter((t) => t.assignee === name && t.status !== "RESOLVED").length;

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Support team</h1>
        <button className="btn ink sm" type="button" onClick={() => setInviting(true)}><Icon name="plus" size={18} />Invite teammate</button>
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "860px" }}>
          <thead><tr><th>Person</th><th>Role</th><th>Languages</th><th>Now</th><th>Open tickets</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {team.map((p, i) => (
                <Row key={p.id} sig={`${p.role}|${load(p.name)}`} active={i === active} index={i} style={{ cursor: "pointer" }} onClick={() => { setActive(i); openFor(i); }}>
                  <td><b>{p.name}</b><br /><span className="muted" style={{ fontSize: "13px" }}>{p.email}</span></td>
                  <td>{p.role}</td>
                  <td>{p.langs}</td>
                  <td><span className={`chip ${p.now.tone}`}>{p.now.text}</span></td>
                  <td>{ready ? load(p.name) : ""}</td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
      </div>
      <Sheet open={inviting} onClose={() => setInviting(false)} label="Invite teammate" dialog>
        <InviteForm onDone={() => setInviting(false)} />
      </Sheet>
      <Sheet open={!!m && !confirm} onClose={() => setPerson(null)} label={m?.name ?? "Teammate"} dialog>
        {m && (
          <>
            <p className="d" style={{ fontSize: 26 }}>{m.name}</p>
            <p className="muted" style={{ fontSize: 15, marginTop: 4 }}>{m.email}. {m.langs}. {load(m.name)} open tickets.</p>
            <p className="lbl" style={{ marginTop: 16 }}>Role</p>
            <Seg
              index={role}
              onChange={setRole}
              label="Role"
              items={ROLES}
              style={{ display: "flex", padding: 4, background: "#f2f4f0", borderRadius: 10, marginTop: 6, fontSize: 15 }}
              onStyle={{ flex: 1, textAlign: "center", padding: "8px 6px", borderRadius: 7, fontWeight: 700, background: "#fff" }}
              offStyle={{ flex: 1, textAlign: "center", padding: "8px 6px", borderRadius: 7, fontWeight: 600, color: "#5b6259", background: "transparent" }}
            />
            <p className="hint" style={{ marginTop: 8 }}>{ROLES[role]}: {ROLES[role] === "Support agent" ? "answer tickets, look up orders, see shop details." : ROLES[role] === "Support lead" ? "agent work plus assign tickets, approve shops, hide listings." : "everything, including suspensions, plans, settings and the team."}</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
              <button type="button" className="btn danger" disabled={m.id === "admin"} title={m.id === "admin" ? "You can't remove yourself" : undefined} onClick={() => setConfirm("remove")}>Remove from team</button>
              <button type="button" className="btn signal" disabled={ROLES[role] === m.role || m.id === "admin"} onClick={() => setConfirm("role")}>Save role</button>
            </div>
            {m.id === "admin" && <p className="hint" style={{ marginTop: 8 }}>Another admin changes your own role.</p>}
          </>
        )}
      </Sheet>
      <Confirm
        open={confirm === "role" && !!m}
        onClose={() => setConfirm(null)}
        title={`Make ${m?.name ?? ""} ${ROLES[role]}?`}
        body={<>They get the new permissions at their next action. {m?.name} gets an email about the change.</>}
        confirm="Change role"
        tone="ink"
        onConfirm={() => {
          if (!m) return;
          const to: RoleKey = ROLES[role];
          update((s) => ({ ...s, team: s.team.map((x) => (x.id === m.id ? { ...x, role: to } : x)) }));
          audit("Changed role", `${m.name}: ${m.role} to ${to}`, "team");
          toast(`${m.name} is now ${to}.`, { tone: "ok" });
          setPerson(null);
        }}
      />
      <Confirm
        open={confirm === "remove" && !!m}
        onClose={() => setConfirm(null)}
        title={`Remove ${m?.name ?? ""} from the team?`}
        body="They are signed out everywhere at once and can't sign in again. Their open tickets go back to the inbox."
        confirm="Remove"
        reason={{ label: "Reason", placeholder: "For example: left the company" }}
        onConfirm={(reason) => {
          if (!m) return;
          update((s) => ({
            ...s,
            team: s.team.filter((x) => x.id !== m.id),
            tickets: Object.fromEntries(Object.entries(s.tickets).map(([k, v]) => [k, v.assignee === m.name ? { ...v, assignee: null } : v]))
          }));
          for (const t of tickets) if (t.assignee === m.name) update((s) => ({ ...s, tickets: { ...s.tickets, [t.id]: { ...s.tickets[t.id], assignee: null } } }));
          audit("Removed teammate", `${m.name}: ${reason}`, "team");
          toast(`${m.name} removed and signed out.`, { tone: "info" });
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
  document: "Documents"
};

export function AuditBoard() {
  const admin = useAdmin();
  const ready = useReady();
  const world = useSnapshot().world;
  const now = useNow(60_000);
  const [q, setQ] = useState("");
  const [range, setRange] = useState<"today" | "week" | "all">("today");
  const [who, setWho] = useState("all");
  const [kind, setKind] = useState("all");
  const [shop, setShop] = useState("all");
  const [pick, setPick] = useState<"range" | "who" | "kind" | "shop" | null>(null);
  const [entry, setEntry] = useState<AuditEntry | null>(null);

  const people = [...new Set(admin.audit.map((a) => a.who))].sort();
  const kinds = [...new Set(admin.audit.map((a) => a.kind))].sort();
  const shops = useMemo(() => [...Object.values(world.shops).map((s) => s.name), "Healthy Bites"].sort(), [world.shops]);
  const needle = q.trim().toLowerCase();
  const rows = admin.audit
    .filter((a) => range === "all" || !now || now - a.at < (range === "today" ? DAY : 7 * DAY))
    .filter((a) => who === "all" || a.who === who)
    .filter((a) => kind === "all" || a.kind === kind)
    .filter((a) => shop === "all" || a.on.includes(shop))
    .filter((a) => !needle || `${a.who} ${a.did} ${a.on}`.toLowerCase().includes(needle));
  const [active, setActive] = useRowNav(rows.length, (i) => rows[i] && setEntry(rows[i]), !pick && !entry);

  const exportCsv = () => {
    downloadCsv("vyapaarmate-audit-log.csv", [["When", "Who", "Did", "On", "From"], ...rows.map((a) => [new Date(a.at).toISOString(), a.who, a.did, a.on, a.from])]);
    audit("Exported audit log", `${rows.length} entries`, "export");
    toast(`Exported ${rows.length} entries. The export itself is now in the log.`, { tone: "ok" });
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Audit log</h1>
        <Inp value={q} onChange={(e) => setQ(e.target.value)} placeholder="Person, shop or ticket" type="search" aria-label="Person, shop or ticket" title="Search (/)" style={{ width: "280px", maxWidth: "100%", gap: "8px", background: "#f2f4f0", borderColor: "#f2f4f0" }} pre={<Icon name="search" size={18} />} />
        <button className="btn out sm" type="button" onClick={exportCsv}><Icon name="download" size={18} />Export</button>
      </div>
      <div role="toolbar" aria-label="Filter the log" style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        <Chip on onClick={() => setPick("range")}>{range === "today" ? "Today" : range === "week" ? "Last 7 days" : "All time"}</Chip>
        <Chip on={who !== "all"} onClick={() => setPick("who")}>{who === "all" ? "Anyone" : who}</Chip>
        <Chip on={kind !== "all"} onClick={() => setPick("kind")}>{kind === "all" ? "Any action" : KIND_LABEL[kind as AuditKind]}</Chip>
        <Chip on={shop !== "all"} onClick={() => setPick("shop")}>{shop === "all" ? "Any shop" : shop}</Chip>
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>When</th><th>Who</th><th>Did</th><th>On</th><th>From</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {rows.slice(0, 200).map((a, i) => (
                <Row key={a.id} sig={a.id} active={i === active} index={i} style={{ cursor: "pointer" }} onClick={() => { setActive(i); setEntry(a); }}>
                  <td>{dm(a.at)}, {time(a.at)}</td>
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
      <ChoiceSheet open={pick === "range"} onClose={() => setPick(null)} title="When" value={range} onPick={setRange} options={[{ value: "today", label: "Today" }, { value: "week", label: "Last 7 days" }, { value: "all", label: "All time" }]} />
      <ChoiceSheet open={pick === "who"} onClose={() => setPick(null)} title="Who" value={who} onPick={setWho} options={[{ value: "all", label: "Anyone" }, ...people.map((p) => ({ value: p, label: p }))]} />
      <ChoiceSheet open={pick === "kind"} onClose={() => setPick(null)} title="Action" value={kind} onPick={setKind} options={[{ value: "all", label: "Any action" }, ...kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))]} />
      <ChoiceSheet open={pick === "shop"} onClose={() => setPick(null)} title="Shop" value={shop} onPick={setShop} options={[{ value: "all", label: "Any shop" }, ...shops.map((s) => ({ value: s, label: s }))]} />
      <Sheet open={!!entry} onClose={() => setEntry(null)} label="Audit entry" dialog>
        {entry && (
          <>
            <p className="d" style={{ fontSize: 26 }}>{entry.did}</p>
            <div style={{ marginTop: 10, fontSize: 15 }}>
              {[["On", entry.on], ["Who", entry.who], ["When", `${dm(entry.at)}, ${time(entry.at)}`], ["From", entry.from], ["Kind", KIND_LABEL[entry.kind]]].map(([k, v]) => (
                <p key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "5px 0" }}><span className="muted">{k}</span><span style={{ textAlign: "right" }}>{v}</span></p>
              ))}
            </div>
            <p className="hint" style={{ marginTop: 8 }}>Entries can&apos;t be edited or deleted.</p>
            <button type="button" className="btn out" style={{ width: "100%", marginTop: 14 }} onClick={() => setEntry(null)}>Close</button>
          </>
        )}
      </Sheet>
    </>
  );
}
