"use client";

import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Icon, Inp, Seg, Sheet, Tick, toast } from "@/ui/vm";
import { useNow, useSnapshot } from "@/features/sync/react";
import { ago } from "@/features/sync/format";
import { ACCESS_AREAS, accessLine, ADMIN_ROLE, TEAM_EMAIL_DOMAIN, teamEmailPattern, toggleAccess, type Permission, type Teammate, type TeamRole } from "@/features/team";
import { useCan } from "./can";
import { Chip, Confirm, dm, Row, Rows, useRowNav } from "./kit";
import { adminCall, useTeam } from "./team-live";

const TABS = {
  style: { display: "inline-flex", padding: 4, background: "#f2f4f0", borderRadius: 10, fontSize: 15, whiteSpace: "nowrap" },
  onStyle: { padding: "8px 12px", borderRadius: 7, fontWeight: 600, background: "#fff" },
  offStyle: { padding: "8px 12px", borderRadius: 7, fontWeight: 600, color: "#5b6259", background: "transparent" }
} as const;

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
/** Roles under their team, in the order the server keeps them. */
const byTeam = (roles: TeamRole[]) => [...new Set(roles.map((r) => r.team))].map((team) => ({ team, roles: roles.filter((r) => r.team === team) }));

function nowOf(p: Teammate, now: number) {
  if (p.state === "invited") return { text: "Invited", tone: "new" };
  if (p.lastSeen && now && now - p.lastSeen < 10 * 60_000) return { text: "Active now", tone: "ok" };
  return { text: p.lastSeen ? `Seen ${ago(p.lastSeen, now)}` : "Not signed in yet", tone: "" };
}

/** Every role, under its team, and what the chosen one may do. */
function RolePick({ roles, value, onPick }: { roles: TeamRole[]; value: string; onPick: (name: string) => void }) {
  const chosen = roles.find((r) => r.name === value);
  return (
    <label className="lbl">
      Role
      <span className="inp" style={{ height: 48 }}>
        <select value={value} onChange={(e) => onPick(e.target.value)}>
          {!chosen && <option value={value}>{value || "Choose a role"}</option>}
          {byTeam(roles).map((t) => (
            <optgroup key={t.team} label={t.team}>
              {t.roles.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
            </optgroup>
          ))}
        </select>
      </span>
      {chosen && <span className="hint">{accessLine(chosen.access)}</span>}
    </label>
  );
}

function AddMember({ team, roles, onDone }: { team: Teammate[]; roles: TeamRole[]; onDone: (sent: boolean) => void }) {
  const [form, setForm] = useState({ name: "", email: "", langs: "English", role: "" });
  const [errors, setErrors] = useState<{ name?: string; email?: string; role?: string; send?: string }>({});
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const check = (f: "name" | "email", v: string) => {
    if (f === "name") return v.trim().length < 2 ? "Add their name" : undefined;
    const e = v.trim().toLowerCase();
    if (!teamEmailPattern.test(e)) return `Use their @${TEAM_EMAIL_DOMAIN} work email`;
    return team.some((m) => m.email === e) ? "This person is already on the team" : undefined;
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const next = { name: check("name", form.name), email: check("email", form.email), role: form.role ? undefined : "Choose a role" };
    setErrors(next);
    if (next.name) return nameRef.current?.focus();
    if (next.email) return emailRef.current?.focus();
    if (next.role) return;
    setBusy(true);
    try {
      const email = form.email.trim().toLowerCase();
      await adminCall("/api/v2/admin/team", "POST", { name: form.name.trim(), email, role: form.role, languages: form.langs.trim() });
      toast(`Invite sent to ${email}. They choose a password, then set up the authenticator app`, { tone: "ok", ms: 4200 });
      onDone(true);
    } catch (e) {
      setErrors({ send: (e as Error).message });
      setBusy(false);
    }
  };
  const field = (f: "name" | "email", label: string, ref: React.RefObject<HTMLInputElement | null>, extra: object) => (
    <label className="lbl">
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
    <form data-form className="set-form" onSubmit={send} noValidate>
      <p className="d" style={{ fontSize: 26 }}>Add a member</p>
      {field("name", "Name", nameRef, { autoComplete: "off", "data-autofocus": true })}
      {field("email", "Work email", emailRef, { type: "email", inputMode: "email", placeholder: `name@${TEAM_EMAIL_DOMAIN}` })}
      <div>
        <RolePick roles={roles} value={form.role} onPick={(role) => (setForm({ ...form, role }), setErrors({ ...errors, role: undefined }))} />
        {errors.role && <p className="field-error" role="alert">{errors.role}</p>}
      </div>
      <label className="lbl">
        Languages
        <Inp value={form.langs} onChange={(e) => setForm({ ...form, langs: e.target.value })} style={{ height: 48 }} />
      </label>
      {errors.send && <p className="field-error" role="alert">{errors.send}</p>}
      <div className="set-buttons">
        <button type="button" className="btn out" onClick={() => onDone(false)}>Cancel</button>
        <button type="submit" className={`btn signal${busy ? " busy" : ""}`} data-submit aria-busy={busy}>Send invite</button>
      </div>
    </form>
  );
}

function Members({ team, roles, run }: { team: Teammate[] | null; roles: TeamRole[]; run: (what: () => Promise<unknown>, done: string) => Promise<void> }) {
  const { world } = useSnapshot();
  const now = useNow(30_000);
  const admin = useCan()("team.role");
  const [only, setOnly] = useState("all");
  const [person, setPerson] = useState<string | null>(null);
  const [role, setRole] = useState("");
  const [confirm, setConfirm] = useState<"role" | "remove" | null>(null);
  const all = useMemo(() => team ?? [], [team]);
  const teams = [...new Set(roles.map((r) => r.team))].filter((t) => all.some((p) => p.team === t));
  const list = all.filter((p) => only === "all" || p.team === only);
  const openFor = (i: number) => {
    if (!list[i]) return;
    setRole(list[i].role);
    setPerson(list[i].id);
  };
  const [active, setActive] = useRowNav(list.length, openFor, !person && !confirm);
  const m = all.find((x) => x.id === person) ?? null;
  const to = roles.find((r) => r.name === role);
  const load = useMemo(() => {
    const open: Record<string, number> = {};
    for (const c of Object.values(world.cases)) if (c.assignee && world.tickets[c.id] && world.tickets[c.id].status !== "RESOLVED") open[c.assignee] = (open[c.assignee] ?? 0) + 1;
    return (id: string) => open[id] ?? 0;
  }, [world]);
  // Who has how many tickets shows to roles that see the support inbox.
  const tickets = useCan()("support.see");
  return (
    <>
      <div role="toolbar" aria-label="Which team" style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
        {["all", ...teams].map((t) => (
          <Chip key={t} on={only === t} onClick={() => (setOnly(t), setActive(-1))}>
            {t === "all" ? "Everyone" : t} {team ? (t === "all" ? all.length : all.filter((p) => p.team === t).length) : ""}
          </Chip>
        ))}
      </div>
      <div style={{ overflowX: "auto", marginTop: 12 }}>
        <table className="tbl" style={{ minWidth: 860 }}>
          <thead><tr><th>Person</th><th>Team</th><th>Role</th><th>Languages</th><th>Now</th>{tickets && <th>Open tickets</th>}</tr></thead>
          <tbody>
            <Rows ready={!!team}>
              {list.map((p, i) => {
                const state = nowOf(p, now);
                return (
                  <Row key={p.id} sig={`${p.role}|${p.state}|${load(p.id)}`} active={i === active} index={i} style={{ cursor: "pointer" }} onClick={() => (setActive(i), openFor(i))}>
                    <td><b>{p.name}</b>{p.you && <span className="muted"> (you)</span>}<br /><span className="muted" style={{ fontSize: 13 }}>{p.email}</span></td>
                    <td>{p.team || "No team"}</td>
                    <td>{p.role}</td>
                    <td>{p.languages || "Not given"}</td>
                    <td><span className={`chip ${state.tone}`}>{state.text}</span></td>
                    {tickets && <td>{load(p.id)}</td>}
                  </Row>
                );
              })}
            </Rows>
          </tbody>
        </table>
      </div>
      <Sheet open={!!m && !confirm} onClose={() => setPerson(null)} label={m?.name ?? "Teammate"} dialog>
        {m && (
          <div className="set-form">
            <div>
              <p className="d" style={{ fontSize: 26 }}>{m.name}</p>
              <p className="muted" style={{ fontSize: 15, marginTop: 4 }}>{[m.email, m.languages].filter(Boolean).join(", ")}</p>
            </div>
            {admin && !m.you ? (
              <>
                <RolePick roles={roles} value={role} onPick={setRole} />
                <div className="set-buttons">
                  <button type="button" className="btn danger" onClick={() => setConfirm("remove")}>Remove from team</button>
                  <button type="button" className="btn signal" disabled={!to || role === m.role} onClick={() => setConfirm("role")}>Save role</button>
                </div>
                {m.state === "invited" && (
                  <button type="button" className="btn out" onClick={() => void run(() => adminCall(`/api/v2/admin/team/${m.id}`, "PATCH", { resend: true }), `A new invite went to ${m.email}`)}>
                    Send the invite again
                  </button>
                )}
              </>
            ) : (
              <div>
                <p style={{ fontWeight: 600 }}>{[m.role, m.team].filter(Boolean).join(", ")}</p>
                <p className="hint" style={{ marginTop: 4 }}>{accessLine(roles.find((r) => r.name === m.role)?.access ?? [])}</p>
                <p className="hint" style={{ marginTop: 12 }}>{m.you ? "Another Admin changes your own role" : "Only an Admin changes roles"}</p>
              </div>
            )}
          </div>
        )}
      </Sheet>
      <Confirm
        open={confirm === "role" && !!m}
        onClose={() => setConfirm(null)}
        title={`Make ${m?.name ?? ""} ${role}?`}
        body={`They are signed out and sign in again with the new role: ${to ? accessLine(to.access) : ""}.${m && m.answers && to && to.access !== "all" && !to.access.includes("support.reply") ? " Their open tickets go back to the inbox." : ""}`}
        confirm="Change role"
        tone={role === ADMIN_ROLE ? "danger" : "ink"}
        onConfirm={() => {
          if (!m) return;
          void run(() => adminCall(`/api/v2/admin/team/${m.id}`, "PATCH", { role }), `${m.name} is now ${role}`);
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

const NEW_TEAM = "\u0000new";

/** What a role may do, tick by tick; without `role` it makes a new one. Everyone reads it, an Admin changes it. */
function RoleForm({ role, roles, held, onDone, onClose, onRemove }: { role: TeamRole | null; roles: TeamRole[]; held: number; onDone: (said: string) => void; onClose: () => void; onRemove: () => void }) {
  const admin = useCan()("team.roles");
  const was: Permission[] = role && role.access !== "all" ? role.access : [];
  const [access, setAccess] = useState<Permission[]>(was);
  const [name, setName] = useState("");
  const [team, setTeam] = useState("Support");
  const [newTeam, setNewTeam] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const edit = admin && role?.access !== "all";
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await adminCall("/api/v2/admin/team/roles", "POST", { name: role?.name ?? name, team: role?.team ?? (team === NEW_TEAM ? newTeam : team), access, add: !role });
      onDone(role ? `${role.name} can now do what you ticked` : `${name.trim()} is ready to give to people`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const has = (p: string) => role?.access === "all" || access.includes(p as Permission);
  return (
    <form data-form className="set-form" onSubmit={save} noValidate>
      <div>
        <p className="d" style={{ fontSize: 26 }}>{role?.name ?? "New role"}</p>
        {role && <p className="muted" style={{ fontSize: 15, marginTop: 4 }}>{role.team}, {people(held)}{role.changed ? `. Changed ${dm(role.changed.at)} by ${role.changed.by}` : ""}</p>}
      </div>
      {!role && (
        <>
          <label className="lbl">
            Name of the role
            <Inp value={name} onChange={(e) => (setName(e.target.value), setError(null))} placeholder="For example: Field visitor" maxLength={40} data-autofocus style={{ height: 48 }} />
          </label>
          <label className="lbl">
            Team
            <span className="inp" style={{ height: 48 }}>
              <select value={team} onChange={(e) => setTeam(e.target.value)}>
                {[...new Set(roles.map((r) => r.team))].map((t) => <option key={t} value={t}>{t}</option>)}
                <option value={NEW_TEAM}>A new team</option>
              </select>
            </span>
          </label>
          {team === NEW_TEAM && (
            <label className="lbl">
              Name of the new team
              <Inp value={newTeam} onChange={(e) => (setNewTeam(e.target.value), setError(null))} maxLength={40} style={{ height: 48 }} />
            </label>
          )}
        </>
      )}
      {role?.access === "all" ? (
        <p className="muted" style={{ fontSize: 15, lineHeight: 1.5 }}>An Admin sees and does everything. Only Admins add people, change roles, change payment and WhatsApp keys and payout details, and act on a shop as its owner. This role can&apos;t be changed.</p>
      ) : (
        ACCESS_AREAS.map((area) => (
          <fieldset key={area.name} disabled={!edit}>
            <legend style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{area.name}</legend>
            {edit
              ? area.permits.map((p) => <Tick key={p.key} on={has(p.key)} onChange={(on) => (setAccess(toggleAccess(access, p.key, on)), setError(null))}>{p.label}</Tick>)
              : area.permits.some((p) => has(p.key))
                ? area.permits.filter((p) => has(p.key)).map((p) => <p key={p.key} style={{ fontSize: 15, lineHeight: 1.4 }}>{p.label}</p>)
                : <p className="muted" style={{ fontSize: 15 }}>Nothing here</p>}
          </fieldset>
        ))
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {edit && held > 0 && <p className="hint">{held === 1 ? "The person with this role is" : `The ${held} people with this role are`} signed out when you save, and sign in again with it</p>}
      {edit ? (
        <>
          <div className="set-buttons">
            <button type="button" className="btn out" onClick={onClose}>Cancel</button>
            <button type="submit" className={`btn signal${busy ? " busy" : ""}`} data-submit aria-busy={busy} disabled={!access.length || (!!role && String(access) === String(was))}>{role ? "Save role" : "Add role"}</button>
          </div>
          {role && (role.changed && role.ready ? (
            <button type="button" className="btn ghost" onClick={onRemove}>Put it back as it came</button>
          ) : !role.ready ? (
            held ? <p className="hint">To remove this role, first give its people another one</p> : <button type="button" className="btn ghost" onClick={onRemove}>Remove this role</button>
          ) : null)}
        </>
      ) : (
        <button type="button" className="btn out" onClick={onClose}>Close</button>
      )}
    </form>
  );
}

function Roles({ team, roles, run }: { team: Teammate[]; roles: TeamRole[]; run: (what: () => Promise<unknown>, done: string) => Promise<void> }) {
  const admin = useCan()("team.roles");
  const [open, setOpen] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TeamRole | null>(null);
  const held = (name: string) => team.filter((p) => p.role === name).length;
  const role = roles.find((r) => r.name === open) ?? null;
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 16 }}>
        <p className="muted" style={{ flex: "1 1 280px", fontSize: 15 }}>A role opens the pages and buttons its people need, and nothing else reaches their screen</p>
        {admin && <button type="button" className="btn out sm" onClick={() => setOpen("")}><Icon name="plus" size={18} />New role</button>}
      </div>
      {byTeam(roles).map((t) => (
        <section key={t.team} aria-label={t.team} style={{ marginTop: 20 }}>
          <h2 className="d" style={{ fontSize: 22 }}>{t.team}</h2>
          <div className="team-roles">
            {t.roles.map((r) => (
              <button key={r.name} type="button" className="card team-role" onClick={() => setOpen(r.name)}>
                <span className="team-role-top"><b>{r.name}</b><span className="muted">{people(held(r.name))}</span></span>
                <span className="muted">{accessLine(r.access)}</span>
                {(r.changed || !r.ready) && <span className="muted team-role-note">{r.ready ? "Changed" : "Added"} by {r.changed?.by}, {r.changed ? dm(r.changed.at) : ""}</span>}
              </button>
            ))}
          </div>
        </section>
      ))}
      <Sheet open={open !== null && !removing} onClose={() => setOpen(null)} label={role?.name ?? "New role"} dialog>
        {open !== null && (
          <RoleForm
            key={open}
            role={role}
            roles={roles}
            held={role ? held(role.name) : 0}
            onClose={() => setOpen(null)}
            onRemove={() => setRemoving(role)}
            onDone={(said) => {
              setOpen(null);
              void run(async () => undefined, said);
            }}
          />
        )}
      </Sheet>
      <Confirm
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={removing?.ready ? `Put ${removing.name} back as it came?` : `Remove ${removing?.name ?? ""}?`}
        body={removing?.ready ? "Its ticks go back to how VyapaarMate set them. The people with this role are signed out and sign in again." : "Nobody has this role now, and it can't be given to anyone after this."}
        confirm={removing?.ready ? "Put back" : "Remove"}
        tone={removing?.ready ? "ink" : "danger"}
        onConfirm={() => {
          if (!removing) return;
          setOpen(null);
          void run(() => adminCall("/api/v2/admin/team/roles", "DELETE", { name: removing.name }), removing.ready ? `${removing.name} is back as it came` : `${removing.name} removed`);
        }}
      />
    </>
  );
}

/** A13: who is on the team, and what each role may see and do. */
export function TeamBoard() {
  const { team, roles, error, reload } = useTeam();
  const admin = useCan()("team.invite");
  const [tab, setTab] = useState(0);
  const [adding, setAdding] = useState(false);
  const run = async (what: () => Promise<unknown>, done: string) => {
    try {
      await what();
      toast(done, { tone: "ok" });
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
    reload();
  };
  const tabs: ReactNode[] = ["Members", "Roles and access"];
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: 32, flex: "1 1 200px" }}>Team and access</h1>
        {admin && <button className="btn ink sm" type="button" disabled={!roles} onClick={() => setAdding(true)}><Icon name="plus" size={18} />Add a member</button>}
      </div>
      <Seg items={tabs} index={tab} onChange={setTab} label="Members or roles" {...TABS} style={{ ...TABS.style, marginTop: 12 }} />
      {error && !team && <p className="field-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      {tab === 0 ? <Members team={team} roles={roles ?? []} run={run} /> : <Roles team={team ?? []} roles={roles ?? []} run={run} />}
      <Sheet open={adding} onClose={() => setAdding(false)} label="Add a member" dialog>
        {adding && <AddMember team={team ?? []} roles={roles ?? []} onDone={(sent) => (setAdding(false), sent && reload())} />}
      </Sheet>
    </>
  );
}
