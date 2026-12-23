"use client";

import Link, { useRouter } from "@/ui/link";
import { useMemo, useState } from "react";
import { Icon, Inp, Switch, Tick, toast } from "@/ui/vm";
import { useNow, useSnapshot } from "@/features/sync/react";
import { time } from "@/features/sync/format";
import { INCIDENT_STEPS, IST_OFFSET_MS, istDay, switchesOf, type Incident, type World } from "@/features/sync/model";
import { DAY, HOUR, KIND_LABEL, MIN } from "./data";
import { useAct, useCan, useOpens } from "./can";
import { Confirm, dm, downloadCsv, enterSends, KV, left, Num, Row, Rows, useRowNav } from "./kit";
import { useDirectory, useReady } from "./live";
import { auditExport, useAdminGet } from "./team-live";

/** IST date (YYYY-MM-DD) of this week's Monday. */
function mondayOf(now: number) {
  const dow = new Date(now + IST_OFFSET_MS).getUTCDay();
  return istDay(now - ((dow + 6) % 7) * DAY);
}

// ---------- A18 Pilot programme ----------
export function WeekOf() {
  const now = useNow(60_000);
  return <>Bengaluru and Andhra Pradesh pilot shops{now ? `, week of ${dm(Date.parse(`${mondayOf(now)}T12:00:00+05:30`))}` : ""}.</>;
}

export function PilotBoard() {
  const router = useRouter();
  const world = useSnapshot().world;
  const dir = useDirectory();
  const ready = useReady();
  const now = useNow(30_000);

  const { rows, kpi } = useMemo(() => {
    const monday = now ? mondayOf(now) : "9999";
    const today = now ? istDay(now) : "";
    const rows = dir
      .filter((r) => r.shop.status !== "REJECTED")
      .map((r) => {
        const id = r.shop.id;
        const hist = world.history.filter((h) => h.shopId === id);
        const orders = Object.values(world.orders).filter((o) => o.shopId === id);
        const week = hist.filter((h) => h.day >= monday).reduce((s, h) => s + h.orders, 0) + orders.filter((o) => istDay(o.createdAt) >= monday).length;
        const customers = Object.values(world.customers).filter((c) => c.shopId === id);
        const repeat = customers.length ? Math.round((customers.filter((c) => c.orders > 1).length / customers.length) * 100) : null;
        const last3 = hist.slice(-3).reduce((s, h) => s + h.orders, 0) + orders.filter((o) => istDay(o.createdAt) === today).length;
        const health =
          r.shop.status === "PENDING"
            ? { text: "Approval", tone: "wait" }
            : r.state === "suspended"
              ? { text: "Suspended", tone: "bad" }
              : !last3
                ? { text: "Quiet 3 days", tone: "bad" }
                : r.state === "paused"
                  ? { text: "Paused by owner", tone: "" }
                  : { text: "Trading daily", tone: "ok" };
        return { r, week, repeat, health, customers };
      });
    const allCustomers = rows.flatMap((x) => x.customers);
    return {
      rows,
      kpi: {
        shops: rows.length,
        active: rows.filter((x) => x.week > 0).length,
        orders: rows.reduce((s, x) => s + x.week, 0),
        repeat: allCustomers.length ? Math.round((allCustomers.filter((c) => c.orders > 1).length / allCustomers.length) * 100) : 0
      }
    };
  }, [dir, world, now]);

  const [active, setActive] = useRowNav(rows.length, (i) => rows[i] && router.push(`/admin/shops/${rows[i].r.shop.slug}`, { transitionTypes: ["nav-forward"] }));
  const live = ready && !!now;

  const report = () => {
    downloadCsv("pilot-weekly-report.csv", [["Shop", "Kind", "City", "Orders this week", "Repeat customers %", "Health"], ...rows.map((x) => [x.r.shop.name, KIND_LABEL[x.r.shop.kind], x.r.shop.city, x.week, x.repeat ?? "", x.health.text])]);
    auditExport(`the pilot report, ${rows.length} shops`);
    toast("Weekly pilot report downloaded", { tone: "ok" });
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Pilot programme</h1>
        <button className="btn out sm" type="button" onClick={report}><Icon name="download" size={18} />Weekly report</button>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}><WeekOf /></p>
      <div className="adm-tiles" style={{ marginTop: "16px" }}>
        {([["Pilot shops", kpi.shops, undefined], ["Ordered at least once this week", kpi.active, undefined], ["Orders through VyapaarMate", kpi.orders, undefined], ["Repeat customers", kpi.repeat, (n: number) => `${n}%`]] as const).map(([label, v, f]) => (
          <div key={label} className="panel" style={{ padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
            <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={live ? v : null} format={f} /></p>
          </div>
        ))}
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>Shop</th><th>Live since</th><th>Orders this week</th><th>Repeat customers</th><th>Health</th></tr></thead>
          <tbody>
            <Rows ready={live}>
              {rows.map((x, i) => (
                <Row key={x.r.shop.id} sig={`${x.week}|${x.health.text}`} active={i === active} index={i} style={{ cursor: "pointer" }} onClick={() => setActive(i)}>
                  <td><b>{x.r.shop.name}</b><br /><span className="muted" style={{ fontSize: "13px" }}>{KIND_LABEL[x.r.shop.kind]}, {x.r.shop.city}</span></td>
                  <td>{x.r.shop.status === "APPROVED" ? dm(x.r.shop.createdAt + DAY) : "Waiting"}</td>
                  <td>{x.r.shop.status === "APPROVED" ? <Num value={live ? x.week : null} className="" /> : "—"}</td>
                  <td>{x.r.shop.status === "APPROVED" && x.repeat !== null ? `${x.repeat}%` : "—"}</td>
                  <td><span className={`chip ${x.health.tone}`}>{x.health.text}</span></td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
      </div>
    </>
  );
}

// ---------- A19 WhatsApp templates ----------
interface TemplateUse {
  name: string;
  category: "Utility" | "Marketing" | "Authentication";
  for: string;
  body: string;
  counts: { sent: number; delivered: number; read: number; failed: number };
  period: "week" | "day";
}
interface Templates {
  connected: boolean;
  logOnly: boolean;
  codesOnWhatsApp: boolean;
  language: string;
  templates: TemplateUse[];
}

function usageLine(t: TemplateUse) {
  const c = t.counts;
  if (t.period === "day") return `${c.sent} in the last day`;
  if (!c.sent) return "None this week";
  return `${c.sent} this week, ${c.delivered} delivered${c.read ? `, ${c.read} read` : ""}${c.failed ? `, ${c.failed} failed` : ""}`;
}

/** A19: the templates VyapaarMate sends in, as approved by Meta, and how they are doing. */
export function TemplatesBoard() {
  const { data, error } = useAdminGet<Templates>("/api/v2/admin/templates", 60_000);
  const list = data?.templates ?? [];
  const [selected, setSelected] = useState(0);
  const [active, setActive] = useRowNav(list.length, (i) => setSelected(i));
  const shown = list[selected] ?? list[0];
  const status = (t: TemplateUse) => {
    if (!data) return { text: "", tone: "" };
    if (t.category === "Authentication") return data.codesOnWhatsApp ? { text: "Sending codes", tone: "ok" } : { text: "Codes go by the log", tone: "new" };
    if (data.connected) return t.counts.failed > t.counts.delivered && t.counts.failed > 0 ? { text: "Failing, check in Meta", tone: "bad" } : { text: "Sending", tone: "ok" };
    return data.logOnly ? { text: "Testing, written to the log", tone: "new" } : { text: "WhatsApp not connected", tone: "wait" };
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>WhatsApp templates</h1>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>The templates every message goes out in, from VyapaarMate&apos;s one WhatsApp number. Each shop&apos;s name fills the first blank.</p>
      {error && !data && <p className="field-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>Template</th><th>Category</th><th>Language</th><th>Status</th><th>Use</th></tr></thead>
          <tbody>
            <Rows ready={!!data}>
              {list.map((t, i) => {
                const st = status(t);
                return (
                  <Row key={t.name} sig={`${st.text}|${usageLine(t)}`} active={i === active || (active < 0 && i === selected)} index={i} style={{ cursor: "pointer" }} onClick={() => { setActive(i); setSelected(i); }}>
                    <td><b>{t.name}</b><br /><span className="muted" style={{ fontSize: "13px" }}>{t.for}</span></td>
                    <td>{t.category}</td>
                    <td>{data?.language === "en" ? "English" : data?.language}</td>
                    <td><span className={`chip ${st.tone}`}>{st.text}</span></td>
                    <td>{usageLine(t)}</td>
                  </Row>
                );
              })}
            </Rows>
          </tbody>
        </table>
      </div>
      {shown && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
          <section style={{ flex: "1 1 360px", minWidth: "0" }}>
            <p className="d" style={{ fontSize: "20px" }}>{shown.name}</p>
            <div style={{ background: "#ece5dd", borderRadius: "16px", padding: "16px", marginTop: "8px" }}>
              <div key={shown.name} className="flash" style={{ background: "#fff", borderRadius: "4px 14px 14px 14px", padding: "12px 14px", maxWidth: "360px", whiteSpace: "pre-line" }}>
                <span style={{ fontWeight: "400", fontSize: "15px" }}>{shown.body}</span>
              </div>
            </div>
          </section>
          <section style={{ flex: "1 1 360px", minWidth: "0" }}>
            <div className="panel" style={{ padding: "14px 16px", marginTop: "36px", fontSize: "14px", lineHeight: "1.5" }}>
              Utility messages carry only order, booking and account facts. Offers go in the marketing template, only to customers who agreed and never after they reply STOP. A change to the words is made in WhatsApp Manager and in docs/whatsapp.md, then approved by Meta.
            </div>
          </section>
        </div>
      )}
    </>
  );
}

// ---------- Switch rows (A20 settings, A24 AI) ----------
function SwitchRow({ label, sub, on, last, onChange, disabled }: { label: string; sub?: string; on: boolean; last?: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: last ? undefined : "1px solid #dfe3dc" }}>
      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
        <b style={{ fontWeight: "600" }}>{label}</b>
        {sub && (
          <>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>{sub}</span>
          </>
        )}
      </span>
      <Switch on={on} label={label} onChange={onChange} disabled={disabled} />
    </div>
  );
}

const FEATURES = [
  { key: "orders", label: "Orders from customers", sub: "Off: nobody can order or book in the apps or on the web; counter bills still work" },
  { key: "signups", label: "New customer accounts", sub: "Off: new people can't make an account; everyone who has one still signs in" },
  { key: "registrations", label: "New business registrations", sub: "Off: the Register a business form says to try later" },
  { key: "offers", label: "WhatsApp offers from shops", sub: "Off: shops can't send offers or reminders; order updates still go" }
] as const;

/** A20: switches the server holds for every business, with who changed them last. */
export function FeatureSwitches() {
  const { world } = useSnapshot();
  const can = useCan();
  const act = useAct();
  const sw = switchesOf(world);
  const [off, setOff] = useState<(typeof FEATURES)[number] | null>(null);
  const set = (f: (typeof FEATURES)[number], on: boolean, note?: string) => {
    if (act("switch.set", { key: f.key, on, ...(note ? { note } : {}) })) toast(`${f.label} ${on ? "on" : "off"} for every business`, { tone: on ? "ok" : "info" });
  };
  const allowed = can("switch.set");
  return (
    <>
      {FEATURES.map((f, i) => (
        <SwitchRow key={f.key} label={f.label} sub={f.sub} on={sw[f.key]} disabled={!allowed} last={i === FEATURES.length - 1} onChange={(on) => (on ? set(f, true) : setOff(f))} />
      ))}
      {sw.at > 0 && <p className="hint" style={{ marginTop: 8 }}>Last changed by {sw.by}, {dm(sw.at)} at {time(sw.at)}</p>}
      {!allowed && <p className="hint" style={{ marginTop: 8 }}>Your role doesn&apos;t change these</p>}
      <Confirm
        open={!!off}
        onClose={() => setOff(null)}
        title={`Switch off ${off?.label.toLowerCase() ?? ""}?`}
        body={`${off?.sub.replace(/^Off: (.)/, (_, c: string) => c.toUpperCase()) ?? ""}. Nothing is deleted, and switching it back on restores it`}
        confirm="Switch off"
        reason={{ label: "Reason, for the audit log", placeholder: "For example: WhatsApp account under review" }}
        onConfirm={(note) => off && set(off, false, note)}
      />
    </>
  );
}

// ---------- A22 Breach response ----------
const incidentNo = (i: Incident) => `INC-${String(i.no).padStart(3, "0")}`;

function StartIncident({ last }: { last: Incident | null }) {
  const act = useAct();
  const can = useCan();
  const opens = useOpens();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = () => {
    if (title.trim().length < 5) return setError("Say in a few words what happened, or that it is a drill.");
    if (act("incident.start", { title: title.trim() })) {
      toast("Incident started. The CERT-In clock is running", { tone: "info" });
      setTitle("");
    }
  };
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Breach response</h1>
        {opens("/admin/health") && <Link className="btn out sm" href="/admin/health" transitionTypes={["nav-back"]}>System health</Link>}
      </div>
      {last ? (
        <div className="panel" style={{ padding: "14px 16px", marginTop: "12px" }}>
          <b>{incidentNo(last)} closed {last.closedAt ? `${dm(last.closedAt)}, ${time(last.closedAt)}` : ""}</b>: {last.title}. {last.steps.filter(Boolean).length} of {INCIDENT_STEPS.length} steps done. {last.note}
        </div>
      ) : (
        <p className="muted" style={{ marginTop: "8px" }}>No incidents yet. Start one the moment personal data may have leaked, or to practise</p>
      )}
      {can("incident.start") ? (
        <div data-form style={{ maxWidth: 560, marginTop: 18 }}>
          <label className="lbl">
            What happened
            <Inp value={title} invalid={!!error} onChange={(e) => (setTitle(e.target.value), setError(null))} onKeyDown={enterSends(start)} placeholder="For example: drill, customer phone numbers in an export" style={{ height: 48 }} />
            {error && <p className="field-error" role="alert">{error}</p>}
          </label>
          <button type="button" className="btn danger" style={{ marginTop: 12 }} onClick={start}>Start an incident</button>
        </div>
      ) : (
        <p className="hint" style={{ marginTop: 12 }}>Your role doesn&apos;t start an incident. Tell an Admin at once</p>
      )}
    </>
  );
}

/** A22: one incident at a time, with its legal clocks, shared live with the whole team. */
export function BreachBoard() {
  const router = useRouter();
  const { world } = useSnapshot();
  const ready = useReady();
  const now = useNow(15_000);
  const act = useAct();
  const can = useCan();
  const opens = useOpens();
  const [closing, setClosing] = useState(false);
  const all = Object.values(world.incidents).sort((a, b) => b.startedAt - a.startedAt);
  const b = all.find((i) => !i.closedAt) ?? null;
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);
  if (!b) return <StartIncident last={all[0] ?? null} />;
  const id = incidentNo(b);
  const noteValue = note?.id === b.id ? note.text : b.note;
  const doneAt = (i: number) => b.steps[i] ?? null;
  const open = INCIDENT_STEPS.filter((_, i) => !doneAt(i)).length;
  const allowed = can("incident.step");

  const tick = (i: number, on: boolean) => act("incident.step", { incidentId: b.id, step: i, done: on });
  const saveNote = () => {
    if (!note || note.id !== b.id || note.text === b.note) return;
    if (act("incident.note", { incidentId: b.id, note: note.text })) toast("Saved to the incident timeline", { tone: "ok" });
  };
  const clock = (hours: number, max = 48) => (now && ready ? left(b.startedAt + hours * HOUR - now, max) : "");

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Incident {id}</h1>
        {allowed && <button type="button" className="btn out sm" onClick={() => setClosing(true)}>Close incident</button>}
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", background: "#fde7e7", color: "#7a1212" }}>
        <b>{b.title}.</b> Started {ready ? `${dm(b.startedAt)}, ${time(b.startedAt)}` : ""} by {b.by}.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "14px" }}>
        <div className={doneAt(3) ? "card" : "slip"} style={{ flex: "1 1 300px", padding: "16px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>Report to CERT-In</b>{doneAt(3) ? <span className="chip ok">Sent {time(doneAt(3)!)}</span> : <span className="chip bad">{clock(6)} left</span>}</p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>Within 6 hours of noticing</p>
        </div>
        <div className="card" style={{ flex: "1 1 300px", padding: "16px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>Tell the Board and the people affected</b>{doneAt(4) ? <span className="chip ok">Sent {time(doneAt(4)!)}</span> : <span className="chip wait">{clock(72, 96)} left</span>}</p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>Within 72 hours, in plain words</p>
        </div>
        <div className="card" style={{ flex: "1 1 300px", padding: "16px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>Review</b>{doneAt(5) ? <span className="chip ok">Written {time(doneAt(5)!)}</span> : <span className="chip new">After the fix</span>}</p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>Timeline, cause and what changed</p>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>Checklist</p>
          {INCIDENT_STEPS.map((s, i) => {
            const at = doneAt(i);
            return (
              <Tick key={i} on={!!at} onChange={(on) => allowed && tick(i, on)} style={{ marginTop: "12px" }}>
                <span>{s}{at && ready ? `, done ${time(at)}` : ""}</span>
              </Tick>
            );
          })}
          <p className="hint" style={{ marginTop: 12 }}>{open ? `${open} ${open === 1 ? "step" : "steps"} left` : "All steps done, close the incident once the Board's report is filed"}</p>
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>Timeline</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            <KV k="Started by">{b.by}</KV>
            <KV k="Started">{ready ? `${dm(b.startedAt)}, ${time(b.startedAt)}` : ""}</KV>
          </div>
          <label className="lbl" style={{ marginTop: "14px" }}>
            Timeline note
            <Inp value={noteValue} readOnly={!allowed} onChange={(e) => setNote({ id: b.id, text: e.target.value })} onBlur={saveNote} onKeyDown={enterSends(saveNote)} multiline style={{ height: "96px", alignItems: "flex-start" }} />
          </label>
          <p className="hint" style={{ marginTop: 6 }}>Enter saves for the whole team, Shift+Enter starts a new line</p>
        </section>
      </div>
      <Confirm
        open={closing}
        onClose={() => setClosing(false)}
        title={`Close ${id}?`}
        body={open ? `${open} ${open === 1 ? "step is" : "steps are"} not ticked yet. Closing stops the clocks; the timeline stays in the audit log.` : "Every step is done. Closing stops the clocks; the timeline stays in the audit log."}
        confirm="Close incident"
        tone={open ? "danger" : "ink"}
        reason={{ label: "What happened and what was fixed", initial: noteValue }}
        onConfirm={(text) => {
          if (!act("incident.close", { incidentId: b.id, note: text })) return;
          toast(`${id} closed`, { tone: "ok" });
          if (opens("/admin/health")) router.push("/admin/health", { transitionTypes: ["nav-back"] });
        }}
      />
    </>
  );
}

// ---------- A24 AI engine ----------
type Group = { label: string; kinds: string[]; unit: "wape" | "score" | "minutes" };
const GROUPS: Group[] = [
  { label: "Demand blend, tiffin and kitchen", kinds: ["tiffin", "kitchen"], unit: "wape" },
  { label: "Demand blend, bakery and kirana", kinds: ["bakery", "kirana"], unit: "wape" },
  { label: "Bookings and no-shows, salons", kinds: ["salon"], unit: "score" },
  { label: "Clinic waits", kinds: ["clinic"], unit: "minutes" }
];

/** Forecast checks on each shop's own history: a 3-day average against "same as yesterday". */
function accuracy(world: World, shopIds: string[]) {
  let err = 0;
  let base = 0;
  let total = 0;
  let held = 0;
  let days = 0;
  const gains: number[] = [];
  for (const id of shopIds) {
    const h = world.history.filter((d) => d.shopId === id).sort((a, b) => a.day.localeCompare(b.day));
    let e1 = 0;
    let e0 = 0;
    for (let i = 3; i < h.length; i++) {
      const f = (h[i - 1].orders + h[i - 2].orders + h[i - 3].orders) / 3;
      const a = h[i].orders;
      e1 += Math.abs(a - f);
      e0 += Math.abs(a - h[i - 1].orders);
      total += a;
      days += 1;
      if (Math.abs(a - f) <= a * 0.25) held += 1;
    }
    err += e1;
    base += e0;
    if (e0) gains.push(1 - e1 / e0);
  }
  gains.sort((a, b) => a - b);
  return { wape: total ? err / total : null, held: days ? held / days : null, median: gains.length ? gains[Math.floor(gains.length / 2)] : null, base };
}

interface MitraUse {
  today: number;
  month: number;
  shops: number;
  gateway: boolean;
}

/**
 * A24: how forecasts hold up on each shop's own history, and Mitra. Forecasts and tips are worked
 * out on each device from the shop's numbers; Mitra's answers come from a language model, which
 * the team can pause for every business at once.
 */
export function AiBoard() {
  const world = useSnapshot().world;
  const dir = useDirectory();
  const ready = useReady();
  const can = useCan();
  const act = useAct();
  const { data: use } = useAdminGet<MitraUse>("/api/v2/admin/mitra", 60_000);
  const [confirm, setConfirm] = useState(false);
  const sw = switchesOf(world);
  const paused = !sw.mitra;
  const approved = dir.filter((r) => r.shop.status === "APPROVED");
  const withHistory = (id: string) => world.history.filter((h) => h.shopId === id).length >= 7;
  const liveShops = approved.filter((r) => r.shop.kind !== "salon" && withHistory(r.shop.id));
  const learning = approved.length - liveShops.length;
  const all = accuracy(world, liveShops.filter((r) => r.shop.kind !== "clinic").map((r) => r.shop.id));

  const clinicErr = useMemo(() => {
    const errs: number[] = [];
    for (const o of Object.values(world.orders)) {
      const shop = world.shops[o.shopId];
      if (shop?.kind !== "clinic") continue;
      const a = o.steps.find((s) => s.status === "ACCEPTED");
      const d = o.steps.find((s) => s.status === "DELIVERED");
      if (a && d) errs.push(Math.abs((d.at - a.at) / MIN - shop.prepMinutes));
    }
    return errs.length ? { mean: Math.round(errs.reduce((s, e) => s + e, 0) / errs.length), held: Math.round((errs.filter((e) => e <= 10).length / errs.length) * 100) } : null;
  }, [world]);

  const pause = (reason: string) => {
    if (act("switch.set", { key: "mitra", on: false, note: reason })) toast("Mitra paused for every business, owners still see their numbers", { tone: "info" });
  };
  const resume = () => {
    if (act("switch.set", { key: "mitra", on: true })) toast("Mitra answers again", { tone: "ok" });
  };
  const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
  const allowed = can("switch.set");

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>AI engine</h1>
        {allowed && (paused ? (
          <button className="btn signal sm" type="button" onClick={resume}>Resume Mitra</button>
        ) : (
          <button className="btn danger sm" type="button" onClick={() => setConfirm(true)}>Pause Mitra</button>
        ))}
      </div>
      {paused && <div className="panel" style={{ padding: "12px 16px", marginTop: 12, background: "#fde7e7", color: "#7a1212" }}><b>Mitra is paused</b> by {sw.by}{sw.mitraNote ? `: ${sw.mitraNote}` : ""}. Owners get no model answers until you resume.</div>}
      <div className="adm-tiles" style={{ marginTop: "16px" }}>
        {([
          ["Shops with forecasts", ready ? liveShops.length : null, "7 or more days of sales", undefined],
          ["Shops still learning", ready ? learning : null, "under 7 days, or salons", undefined],
          ["Median gain over baseline", ready && all.median !== null ? Math.round(all.median * 100) : null, "error vs same as yesterday", (n: number) => `${n}%`],
          ["Mitra questions this month", use ? use.month : null, use ? `${use.shops} ${use.shops === 1 ? "business" : "businesses"} asked` : "", undefined]
        ] as const).map(([label, v, sub, f]) => (
          <div key={label} className="panel" style={{ padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
            <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={v} format={f} /></p>
            <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>{sub}</p>
          </div>
        ))}
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "980px" }}>
          <thead><tr><th>Model</th><th>Shops</th><th>Error, on their history</th><th>Range held</th><th>Drift</th><th>State</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {GROUPS.map((g) => {
                const shops = approved.filter((r) => g.kinds.includes(r.shop.kind));
                const acc = g.unit === "wape" ? accuracy(world, shops.map((r) => r.shop.id)) : null;
                const watch = acc?.wape !== null && acc?.wape !== undefined && acc.wape > 0.2;
                const state = g.unit === "score" ? { text: "Learning", tone: "new" } : { text: "Live", tone: "ok" };
                return (
                  <Row key={g.label} sig={state.text}>
                    <td>{g.label}</td>
                    <td>{shops.length}</td>
                    <td>{g.unit === "wape" ? `${pct(acc?.wape ?? null)} WAPE` : g.unit === "minutes" ? (clinicErr ? `${clinicErr.mean} min off` : can("orders.see") ? "No visits yet" : "Needs a role that sees orders") : "Learning, not scored yet"}</td>
                    <td>{g.unit === "wape" ? `${pct(acc?.held ?? null)} of days` : g.unit === "minutes" ? (clinicErr ? `${clinicErr.held}% of tokens` : "—") : "—"}</td>
                    <td><span className={`chip ${watch ? "wait" : "ok"}`}>{watch ? "Watch" : "Normal"}</span></td>
                    <td><span className={`chip ${state.tone}`}>{state.text}</span></td>
                  </Row>
                );
              })}
              <Row key="words" sig={paused ? "p" : "l"}>
                <td>Mitra, answers in words and voice</td>
                <td>{use ? use.shops : "—"}</td>
                <td>Checked against the shop&apos;s own numbers</td>
                <td>—</td>
                <td>—</td>
                <td><span className={`chip ${paused ? "bad" : use && !use.gateway ? "wait" : "ok"}`}>{paused ? "Paused" : use && !use.gateway ? "Model not set up" : "Live"}</span></td>
              </Row>
            </Rows>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "20px" }}>Switches</p>
          <SwitchRow label="Mitra's answers" sub="Off: owners see their numbers on Money and Reports, with no model answers" on={!paused} disabled={!allowed} last onChange={(on) => (on ? resume() : setConfirm(true))} />
          {!allowed && <p className="hint" style={{ marginTop: 8 }}>Your role doesn&apos;t pause Mitra</p>}
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "20px" }}>Mitra this month</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            <KV k="Questions today">{use ? use.today : "—"}</KV>
            <KV k="Questions this month">{use ? use.month : "—"}</KV>
            <KV k="Businesses that asked">{use ? use.shops : "—"}</KV>
            <KV k="Days of sales history">{ready ? world.history.length : "—"}</KV>
          </div>
          <p className="hint" style={{ marginTop: 8 }}>Questions and answers are not kept, only when one was asked</p>
        </section>
      </div>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Pause Mitra for every business?"
        body="Owners get no model answers until you resume. Their numbers, forecasts and tips stay on Money and Reports. Use this if answers go wrong."
        confirm="Pause Mitra"
        reason={{ label: "Reason", placeholder: "For example: answers mixing up two shops' numbers" }}
        onConfirm={pause}
      />
    </>
  );
}
