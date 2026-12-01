"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon, Inp, Seg, Sheet, Switch, Tick, toast } from "@/ui/vm";
import { useNow, useSnapshot } from "@/features/sync/react";
import { time } from "@/features/sync/format";
import { IST_OFFSET_MS, istDay, type World } from "@/features/sync/model";
import { AI_SWITCHES, BREACH_STEPS, DAY, FLAGS, HOUR, KIND_LABEL, MIN, type Template } from "./data";
import { Confirm, dm, downloadCsv, enterSends, flashEl, KV, left, Num, Row, Rows, useRowNav } from "./kit";
import { delaySamples, useDirectory, useReady, useSyncDelay } from "./live";
import { useHealthLines } from "./overview";
import { audit, update, useAdmin } from "./store";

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
    audit("Downloaded pilot report", `${rows.length} shops`, "export");
    toast("Weekly pilot report downloaded.", { tone: "ok" });
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Pilot programme</h1>
        <button className="btn out sm" type="button" onClick={report}><Icon name="download" size={18} />Weekly report</button>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}><WeekOf /></p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {([["Pilot shops", kpi.shops, undefined], ["Ordered at least once this week", kpi.active, undefined], ["Orders through VyapaarMate", kpi.orders, undefined], ["Repeat customers", kpi.repeat, (n: number) => `${n}%`]] as const).map(([label, v, f]) => (
          <div key={label} className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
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
const STATUS: Record<Template["status"], { text: string; tone: string }> = {
  approved: { text: "Approved", tone: "ok" },
  rejected: { text: "Rejected by Meta", tone: "bad" },
  review: { text: "In review at Meta", tone: "wait" }
};
const LANGS = ["English", "Telugu", "Kannada", "Hindi"];
const SCRIPT_FONT = "'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Telugu', sans-serif";

function useUse(world: World, now: number) {
  return useMemo(() => {
    const monday = now ? mondayOf(now) : "9999";
    const week = Object.values(world.messages).filter((m) => istDay(m.at) >= monday);
    return {
      orders: week.filter((m) => m.text.includes("we got order")).length,
      ready: week.filter((m) => /is ready for pickup|on its way/.test(m.text)).length,
      queue: week.filter((m) => m.text.includes("booking #") && m.text.includes("confirmed")).length
    };
  }, [world.messages, now]);
}

function TemplateForm({ initial, onDone }: { initial: Template | null; onDone: () => void }) {
  const admin = useAdmin();
  const [name, setName] = useState(initial?.name ?? "");
  const [cat, setCat] = useState(initial?.category === "Marketing" ? 1 : 0);
  const [lang, setLang] = useState(Math.max(0, LANGS.indexOf(initial?.bodyLang ?? "English")));
  const [body, setBody] = useState(initial ? "{{shop}}: order #{{token}} total is ₹{{amount}}. Pay at the counter or by UPI when you collect it." : "{{shop}}: ");
  const [errors, setErrors] = useState<{ name?: string; body?: string }>({});
  const check = () => {
    const e: { name?: string; body?: string } = {};
    if (!/^[a-z][a-z0-9_]{2,40}$/.test(name)) e.name = "Use lower-case letters, numbers and _ only, like delivery_delay.";
    else if (!initial && admin.templates.some((t) => t.name === name)) e.name = `${name} already exists.`;
    if (!body.includes("{{shop}}")) e.body = "Start with {{shop}} so customers know who is writing.";
    else if (cat === 0 && /offer|discount|% off|sale|free/i.test(body)) e.body = "Utility messages may only carry order or booking facts. Make it a Marketing template instead.";
    return e;
  };
  const send = () => {
    const e = check();
    setErrors(e);
    if (e.name || e.body) return;
    const t: Template = { name, category: cat ? "Marketing" : "Utility", langs: LANGS[lang], status: "review", use: cat ? "shop" : "none", body, bodyLang: LANGS[lang] };
    update((s) => ({ ...s, templates: initial ? s.templates.map((x) => (x.name === initial.name ? { ...x, ...t, langs: x.langs } : x)) : [...s.templates, t] }));
    audit(initial ? "Sent template again" : "Sent template to Meta", name, "template");
    toast(`${name} sent to Meta for review. It usually takes a few minutes.`, { tone: "ok" });
    window.setTimeout(() => {
      update((s) => ({ ...s, templates: s.templates.map((x) => (x.name === name && x.status === "review" ? { ...x, status: "approved", note: undefined } : x)) }));
      toast(`Meta approved ${name}.`, { tone: "ok" });
    }, 7000);
    onDone();
  };
  return (
    <div data-form>
      <p className="d" style={{ fontSize: 26 }}>{initial ? `Rewrite ${initial.name}` : "New template"}</p>
      {initial?.note && <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Meta said: {initial.note.replace("Rewrite: ", "")}.</p>}
      <label className="lbl" style={{ marginTop: 14 }}>
        Name
        <Inp value={name} readOnly={!!initial} invalid={!!errors.name} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))} data-autofocus={!initial || undefined} placeholder="delivery_delay" style={{ height: 48 }} />
        {errors.name && <p className="field-error" role="alert">{errors.name}</p>}
      </label>
      <p className="lbl" style={{ marginTop: 14 }}>Category</p>
      <Seg index={cat} onChange={setCat} label="Category" items={["Utility", "Marketing"]} style={{ display: "flex", padding: 4, background: "#f2f4f0", borderRadius: 10, marginTop: 6 }} onStyle={{ flex: 1, textAlign: "center", padding: "8px", borderRadius: 7, fontWeight: 700, background: "#fff" }} offStyle={{ flex: 1, textAlign: "center", padding: "8px", borderRadius: 7, fontWeight: 600, color: "#5b6259", background: "transparent" }} />
      <p className="lbl" style={{ marginTop: 14 }}>Language</p>
      <Seg index={lang} onChange={setLang} label="Language" items={LANGS} style={{ display: "flex", padding: 4, background: "#f2f4f0", borderRadius: 10, marginTop: 6, fontSize: 15 }} onStyle={{ flex: 1, textAlign: "center", padding: "8px 4px", borderRadius: 7, fontWeight: 700, background: "#fff" }} offStyle={{ flex: 1, textAlign: "center", padding: "8px 4px", borderRadius: 7, fontWeight: 600, color: "#5b6259", background: "transparent" }} />
      <label className="lbl" style={{ marginTop: 14 }}>
        Message
        <Inp value={body} multiline invalid={!!errors.body} onChange={(e) => setBody(e.target.value)} onKeyDown={enterSends(send)} style={{ minHeight: 96 }} />
        {errors.body && <p className="field-error" role="alert">{errors.body}</p>}
        <span className="hint">Use {"{{shop}}"}, {"{{token}}"}, {"{{minutes}}"} for the facts each order fills in.</span>
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
        <button type="button" className="btn out" onClick={onDone}>Cancel</button>
        <button type="button" className="btn signal" data-submit onClick={send}>Send to Meta</button>
      </div>
    </div>
  );
}

export function TemplatesBoard() {
  const admin = useAdmin();
  const world = useSnapshot().world;
  const ready = useReady();
  const now = useNow(30_000);
  const use = useUse(world, now);
  const list = admin.templates;
  const [selected, setSelected] = useState("order_ready");
  const [form, setForm] = useState<Template | "new" | null>(null);
  const [active, setActive] = useRowNav(list.length, (i) => {
    const t = list[i];
    if (!t) return;
    setSelected(t.name);
    if (t.status === "rejected") setForm(t);
  }, !form);
  const shown = list.find((t) => t.name === selected) ?? list[0];
  const usageOf = (t: Template) => (t.use === "shop" ? "Shop-owned" : t.use === "none" ? (t.note ?? "Not used yet") : `${ready ? use[t.use] : "—"} this week`);

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>WhatsApp templates</h1>
        <button className="btn ink sm" type="button" onClick={() => setForm("new")}><Icon name="plus" size={18} />New template</button>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>Shared templates every shop uses for updates. Offer templates belong to each shop and are approved per shop.</p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>Template</th><th>Category</th><th>Languages</th><th>Meta status</th><th>Use</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {list.map((t, i) => (
                <Row key={t.name} sig={`${t.status}|${usageOf(t)}`} active={i === active || (active < 0 && t === shown)} index={i} style={{ cursor: "pointer" }} onClick={() => { setActive(i); setSelected(t.name); }}>
                  <td><b>{t.name}</b></td>
                  <td>{t.category}</td>
                  <td>{t.langs}</td>
                  <td><span className={`chip ${STATUS[t.status].tone}`}>{STATUS[t.status].text}</span></td>
                  <td>{t.status === "rejected" ? <button type="button" className="btn out sm" onClick={(e) => { e.stopPropagation(); setForm(t); }}>{t.note ?? "Rewrite"}</button> : usageOf(t)}</td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "20px" }}>{shown.name}, {shown.bodyLang}</p>
          <div style={{ background: "#ece5dd", borderRadius: "16px", padding: "16px", marginTop: "8px" }}>
            <div key={shown.name} className="flash" style={{ background: "#fff", borderRadius: "4px 14px 14px 14px", padding: "12px 14px", maxWidth: "360px" }}>
              <span style={{ fontFamily: shown.bodyLang === "English" ? undefined : SCRIPT_FONT, fontWeight: "400", fontSize: "15px" }}>{shown.body}</span>
            </div>
          </div>
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <div className="panel" style={{ padding: "14px 16px", marginTop: "36px", fontSize: "14px", lineHeight: "1.5" }}>Utility messages may only carry order or booking facts. Anything promotional goes in a shop&apos;s own marketing template, sent only to customers who agreed.</div>
        </section>
      </div>
      <Sheet open={!!form} onClose={() => setForm(null)} label="Template" dialog>
        {form && <TemplateForm initial={form === "new" ? null : form} onDone={() => setForm(null)} />}
      </Sheet>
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

export function FeatureSwitches() {
  const admin = useAdmin();
  const [off, setOff] = useState<string | null>(null);
  const set = (key: string, on: boolean) => {
    const f = FLAGS.find((x) => x.key === key);
    update((s) => ({ ...s, flags: { ...s.flags, [key]: on } }));
    audit(on ? "Switched on feature" : "Switched off feature", f?.label ?? key, "settings");
    toast(`${f?.label} is ${on ? "on" : "off"} for every shop.`, { tone: on ? "ok" : "info" });
  };
  const turning = FLAGS.find((f) => f.key === off);
  return (
    <>
      {FLAGS.map((f, i) => (
        <SwitchRow key={f.key} label={f.label} sub={f.sub} on={admin.flags[f.key] ?? f.on} last={i === FLAGS.length - 1} onChange={(on) => (on ? set(f.key, true) : setOff(f.key))} />
      ))}
      <Confirm open={!!turning} onClose={() => setOff(null)} title={`Switch off ${turning?.label ?? ""}?`} body="Shops using it lose it at their next refresh. Nothing is deleted; switching it back on restores it." confirm="Switch off" onConfirm={() => turning && set(turning.key, false)} />
    </>
  );
}

// ---------- A21 System health ----------
const HISTORY = [90, 86, 88, 80, 84, 70, 76, 60, 66, 72, 58, 62, 40, 52, 48, 50];
const yOf = (ms: number) => Math.max(6, Math.min(114, 110 - ms * 0.16));

export function HealthBoard() {
  const snap = useSnapshot();
  const admin = useAdmin();
  const ready = useReady();
  const p95 = useSyncDelay();
  const { whatsapp, queued } = useHealthLines();
  const [busy, setBusy] = useState(false);
  const fixed = !!admin.webhookFixedAt;
  const errors = snap.notices.filter((n) => n.tone === "error").length;
  const errRate = Math.round((errors / Math.max(1, snap.recent.length + snap.pending.length + 20)) * 1000);
  const recent = delaySamples().slice(-6);
  const points = [...HISTORY.slice(0, HISTORY.length - recent.length), ...recent.map(yOf)].map((y, i, all) => `${Math.round((i * 600) / (all.length - 1))},${Math.round(y)}`).join(" ");

  const card = (label: string, chip: { text: string; tone: string }, value: number | null, format?: (n: number) => string) => (
    <div className="card" style={{ flex: "1 1 220px", padding: "14px" }}>
      <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span className="muted" style={{ fontSize: "13px" }}>{label}</span><span className={`chip ${chip.tone}`}>{chip.text}</span></p>
      <p style={{ fontSize: "30px", marginTop: "4px" }}><Num value={value} format={format} /></p>
    </div>
  );

  const retry = (el: HTMLElement | null) => {
    setBusy(true);
    window.setTimeout(() => {
      update((s) => ({ ...s, webhookFixedAt: Date.now() }));
      audit("Retried webhooks", "Cashfree to Glow Salon", "settings");
      toast("Webhooks delivered to Glow Salon. 3 payments matched.", { tone: "ok" });
      setBusy(false);
      flashEl(el);
    }, 1400);
  };

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {card("Sync delay, 95th percentile", p95 === null ? { text: "Measuring", tone: "" } : p95 > 500 ? { text: "Slow", tone: "wait" } : { text: "Normal", tone: "ok" }, p95, (n) => `${n} ms`)}
        {card("Background jobs waiting", queued > 5 ? { text: "Busy", tone: "wait" } : { text: "Normal", tone: "ok" }, ready ? queued + snap.pending.length : null)}
        {card("API errors, last hour", errRate > 10 ? { text: "Look", tone: "wait" } : { text: "Normal", tone: "ok" }, ready ? errRate : null, (n) => `${(n / 10).toFixed(1)}%`)}
        {card("Webhook failures, today", fixed ? { text: "Normal", tone: "ok" } : { text: "Look", tone: "wait" }, ready ? 3 : null)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>Sync delay, last 24 hours</p>
          <div className="panel" style={{ padding: "14px", marginTop: "8px" }}>
            <svg viewBox="0 0 600 120" width="100%" height="120" role="img" aria-label={`Sync delay over the last 24 hours; now ${p95 ?? "being measured"}${p95 !== null ? " ms" : ""}, alert level 500 ms`}>
              <polyline fill="none" stroke="#000" strokeWidth="2.5" points={points} style={{ transition: "all 320ms var(--ease)" }}></polyline>
              <line x1="0" y1="30" x2="600" y2="30" stroke="#c21f1f" strokeDasharray="6 6"></line>
            </svg>
            <p className="muted" style={{ fontSize: "12px" }}>Red line: alert level (500 ms). The right end is live.</p>
          </div>
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>Needs a look</p>
          <div style={{ marginTop: "6px" }}>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", flexWrap: "wrap" }}>
              <span style={{ flex: "1 1 200px", fontSize: "16px", lineHeight: "1.35" }}>
                Cashfree webhooks to Glow Salon
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>{fixed && admin.webhookFixedAt ? `Delivered after a manual retry at ${time(admin.webhookFixedAt)}` : "3 failed retries since 11:40 am"}</span>
              </span>
              {fixed ? (
                <span className="chip ok">OK</span>
              ) : (
                <>
                  <span className="chip wait">Retrying</span>
                  <button type="button" className={`btn out sm${busy ? " busy" : ""}`} onClick={(e) => retry(e.currentTarget.parentElement)}>Retry now</button>
                </>
              )}
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>WhatsApp send queue<br /><span className="muted" style={{ fontSize: "14px" }}>{queued ? `${queued} on their way` : "Normal"}</span></span>
              <span className={`chip ${whatsapp.tone}`}>{whatsapp.tone === "ok" ? "OK" : whatsapp.text}</span>
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>SMS codes delivered<br /><span className="muted" style={{ fontSize: "14px" }}>Normal</span></span>
              <span className="chip ok">OK</span>
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Database backups<br /><span className="muted" style={{ fontSize: "14px" }}>Last 3:00 am, checked</span></span>
              <span className="chip ok">OK</span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

// ---------- A22 Breach response ----------
export function BreachBoard() {
  const router = useRouter();
  const admin = useAdmin();
  const ready = useReady();
  const now = useNow(15_000);
  const [closing, setClosing] = useState(false);
  const b = admin.breach;
  const id = `INC-${String(b.no).padStart(3, "0")}`;
  const [note, setNote] = useState<string | null>(null);
  const noteValue = note ?? b.note;
  const doneAt = (i: number) => b.ticks[i] ?? null;
  const open = BREACH_STEPS.filter((_, i) => !doneAt(i)).length;

  const tick = (i: number, on: boolean) => {
    update((s) => ({ ...s, breach: { ...s.breach, ticks: s.breach.ticks.map((t, j) => (j === i ? (on ? Date.now() : null) : t)) } }));
    audit(on ? "Ticked incident step" : "Unticked incident step", `${id}: ${BREACH_STEPS[i].text}`, "incident");
  };
  const saveNote = () => {
    if (note === null || note === b.note) return;
    update((s) => ({ ...s, breach: { ...s.breach, note } }));
    audit("Updated incident timeline", id, "incident");
    toast("Saved to the incident timeline.", { tone: "ok" });
  };
  const clock = (hours: number, max = 48) => (now && ready ? left(b.startedAt + hours * HOUR - now, max) : "");

  if (ready && b.closedAt) {
    return (
      <>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
          <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Incident {id}</h1>
          <Link className="btn out sm" href="/admin/health" transitionTypes={["nav-back"]}>System health</Link>
        </div>
        <div className="panel" style={{ padding: "14px 16px", marginTop: "12px" }}>
          <b>Closed {dm(b.closedAt)}, {time(b.closedAt)}</b> by Admin. {BREACH_STEPS.filter((_, i) => doneAt(i)).length} of {BREACH_STEPS.length} steps done. The timeline is kept with the audit log.
        </div>
        <button
          type="button"
          className="btn danger sm"
          style={{ marginTop: 16 }}
          onClick={() => {
            const no = b.no + 1;
            update((s) => ({ ...s, breach: { no, startedAt: Date.now(), closedAt: null, ticks: BREACH_STEPS.map(() => null), note: "" } }));
            setNote(null);
            audit("Started incident drill", `INC-${String(no).padStart(3, "0")}`, "incident");
            toast("Drill started. The CERT-In clock is running.", { tone: "info" });
          }}
        >
          Start a new drill
        </button>
      </>
    );
  }

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Incident {id}</h1>
        <button type="button" className="btn out sm" onClick={() => setClosing(true)}>Close incident</button>
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", background: "#fde7e7", color: "#7a1212" }}>
        <b>Drill.</b> Practice run started {ready ? `${dm(b.startedAt)}, ${time(b.startedAt)}` : ""} by Admin. Suspected leak of customer phone numbers from an export.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "14px" }}>
        <div className={doneAt(3) ? "card" : "slip"} style={{ flex: "1 1 300px", padding: "16px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>Report to CERT-In</b>{doneAt(3) ? <span className="chip ok">Sent {time(doneAt(3)!)}</span> : <span className="chip bad">{clock(6)} left</span>}</p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>Within 6 hours of noticing</p>
        </div>
        <div className="card" style={{ flex: "1 1 300px", padding: "16px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>Tell the Data Protection Board</b>{doneAt(5) ? <span className="chip ok">Sent {time(doneAt(5)!)}</span> : <span className="chip wait">{clock(72, 96)} left</span>}</p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>Within 72 hours, full report</p>
        </div>
        <div className="card" style={{ flex: "1 1 300px", padding: "16px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>Tell affected people</b>{doneAt(4) ? <span className="chip ok">Sent {time(doneAt(4)!)}</span> : <span className="chip new">Draft ready</span>}</p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>Without delay, in plain words</p>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>Checklist</p>
          {BREACH_STEPS.map((s, i) => {
            const at = doneAt(i);
            return (
              <Tick key={i} on={!!at} onChange={(on) => tick(i, on)} style={{ marginTop: "12px" }}>
                <span>{s.text}{at && ready ? (i < 3 ? ` at ${time(at)}` : `, done ${time(at)}`) : ""}</span>
              </Tick>
            );
          })}
          <p className="hint" style={{ marginTop: 12 }}>{open ? `${open} ${open === 1 ? "step" : "steps"} left.` : "All steps done. Close the incident when the board report is filed."}</p>
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>People</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            <KV k="Lead">Admin</KV>
            <KV k="Security">[name]</KV>
            <KV k="Legal">[lawyer]</KV>
            <KV k="Shop told">Sri Sai Tiffins{ready ? `, ${time(b.startedAt + 20 * MIN)}` : ""}</KV>
          </div>
          <label className="lbl" style={{ marginTop: "14px" }}>
            Timeline note
            <Inp value={noteValue} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} onKeyDown={enterSends(saveNote)} multiline style={{ height: "72px", alignItems: "flex-start" }} />
          </label>
          <p className="hint" style={{ marginTop: 6 }}>Enter saves, Shift+Enter starts a new line.</p>
        </section>
      </div>
      <Confirm
        open={closing}
        onClose={() => setClosing(false)}
        title={`Close ${id}?`}
        body={open ? `${open} ${open === 1 ? "step is" : "steps are"} not ticked yet. Closing stops the clocks; the timeline stays in the audit log.` : "Every step is done. Closing stops the clocks; the timeline stays in the audit log."}
        confirm="Close incident"
        tone={open ? "danger" : "ink"}
        onConfirm={() => {
          update((s) => ({ ...s, breach: { ...s.breach, closedAt: Date.now(), note: noteValue } }));
          audit("Closed incident", id, "incident");
          toast(`${id} closed.`, { tone: "ok" });
          router.push("/admin/health", { transitionTypes: ["nav-back"] });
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

/** Forecast checks on the demo history: a 3-day average against "same as yesterday". */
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

export function AiBoard() {
  const world = useSnapshot().world;
  const admin = useAdmin();
  const dir = useDirectory();
  const ready = useReady();
  const [confirm, setConfirm] = useState<string | null>(null);
  const paused = admin.aiPaused;
  const approved = dir.filter((r) => r.shop.status === "APPROVED");
  const withHistory = (id: string) => world.history.filter((h) => h.shopId === id).length >= 7;
  const liveShops = approved.filter((r) => r.shop.kind !== "salon" && withHistory(r.shop.id));
  const shadow = dir.length - liveShops.length - dir.filter((r) => r.shop.status === "REJECTED").length;
  const all = accuracy(world, liveShops.filter((r) => r.shop.kind !== "clinic").map((r) => r.shop.id));
  const sharing = approved.filter((r) => r.billing.plan !== "free").length;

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

  const setSwitch = (key: string, on: boolean) => {
    const s = AI_SWITCHES.find((x) => x.key === key);
    update((st) => ({ ...st, ai: { ...st.ai, [key]: on }, aiPaused: on ? false : st.aiPaused }));
    audit(on ? "Switched on AI feature" : "Switched off AI feature", s?.label ?? key, "settings");
    toast(`${s?.label} ${on ? "on" : "off"} for every shop.`, { tone: on ? "ok" : "info" });
  };
  const pauseAll = (reason: string) => {
    update((st) => ({ ...st, aiPaused: true }));
    audit("Paused all AI", reason, "settings");
    toast("All AI paused. Shops see their plain numbers only.", { tone: "info" });
  };
  const resume = () => {
    update((st) => ({ ...st, aiPaused: false }));
    audit("Resumed AI", "Switches as they were", "settings");
    toast("AI resumed with the switches as they were.", { tone: "ok" });
  };
  const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
  const turning = AI_SWITCHES.find((x) => x.key === confirm);

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>AI engine</h1>
        {paused ? (
          <button className="btn signal sm" type="button" onClick={resume}>Resume AI</button>
        ) : (
          <button className="btn danger sm" type="button" onClick={() => setConfirm("all")}>Pause all AI</button>
        )}
      </div>
      {paused && <div className="panel" style={{ padding: "12px 16px", marginTop: 12, background: "#fde7e7", color: "#7a1212" }}><b>Paused.</b> No forecasts, tips or voice answers reach shops until you resume.</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {([
          ["Shops with forecasts live", ready ? (paused ? 0 : liveShops.length) : null, "passed the accuracy gate", undefined],
          ["Shops in shadow", ready ? shadow : null, "learning, not shown yet", undefined],
          ["Median gain over baseline", ready && all.median !== null ? Math.round(all.median * 100) : null, "error vs same as yesterday", (n: number) => `${n}%`],
          ["Shops sharing totals", ready ? sharing : null, "opted in", undefined]
        ] as const).map(([label, v, sub, f]) => (
          <div key={label} className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
            <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={v} format={f} /></p>
            <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>{sub}</p>
          </div>
        ))}
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "980px" }}>
          <thead><tr><th>Model</th><th>Shops</th><th>Error, last 28 days</th><th>Range held</th><th>Drift</th><th>State</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {GROUPS.map((g) => {
                const shops = approved.filter((r) => g.kinds.includes(r.shop.kind));
                const acc = g.unit === "wape" ? accuracy(world, shops.map((r) => r.shop.id)) : null;
                const watch = acc?.wape !== null && acc?.wape !== undefined && acc.wape > 0.2;
                const state = paused ? { text: "Paused", tone: "bad" } : g.unit === "score" ? { text: "Shadow", tone: "new" } : { text: "Live", tone: "ok" };
                return (
                  <Row key={g.label} sig={state.text}>
                    <td>{g.label}</td>
                    <td>{shops.length}</td>
                    <td>{g.unit === "wape" ? `${pct(acc?.wape ?? null)} WAPE` : g.unit === "minutes" ? (clinicErr ? `${clinicErr.mean} min off` : "No visits yet") : "Learning, not scored yet"}</td>
                    <td>{g.unit === "wape" ? `${pct(acc?.held ?? null)} of days` : g.unit === "minutes" ? (clinicErr ? `${clinicErr.held}% of tokens` : "—") : "—"}</td>
                    <td><span className={`chip ${watch ? "wait" : "ok"}`}>{watch ? "Watch" : "Normal"}</span></td>
                    <td><span className={`chip ${state.tone}`}>{state.text}</span></td>
                  </Row>
                );
              })}
              <Row key="words" sig={paused ? "p" : "l"}>
                <td>Words and voice</td>
                <td>—</td>
                <td>None blocked by the fact check</td>
                <td>—</td>
                <td>—</td>
                <td><span className={`chip ${paused ? "bad" : "ok"}`}>{paused ? "Paused" : "Live"}</span></td>
              </Row>
            </Rows>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "20px" }}>Switches</p>
          {AI_SWITCHES.map((s, i) => (
            <SwitchRow key={s.key} label={s.label} sub={s.sub} on={!paused && (admin.ai[s.key] ?? s.on)} disabled={paused} last={i === AI_SWITCHES.length - 1} onChange={(on) => (on ? setSwitch(s.key, true) : setConfirm(s.key))} />
          ))}
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "20px" }}>This month</p>
          <div style={{ marginTop: "8px", fontSize: "15px" }}>
            <KV k="Nightly runs">{ready ? `${world.history.length} done, 0 failed and retried` : "—"}</KV>
            <KV k="Compute cost">Not metered in the demo</KV>
            <KV k="Language model cost">Not metered in the demo</KV>
            <KV k="Owner thumbs down">0, read weekly</KV>
          </div>
        </section>
      </div>
      <Confirm
        open={confirm === "all"}
        onClose={() => setConfirm(null)}
        title="Pause all AI?"
        body="Forecasts, price tips and voice answers stop for every shop at once. Shops keep their plain numbers. Use this if a model misbehaves."
        confirm="Pause all AI"
        reason={{ label: "Reason", placeholder: "For example: forecasts far off after a holiday" }}
        onConfirm={pauseAll}
      />
      <Confirm open={!!turning} onClose={() => setConfirm(null)} title={`Switch off ${turning?.label ?? ""}?`} body="Shops stop seeing it at their next refresh. Switching it back on restores it." confirm="Switch off" onConfirm={() => turning && setSwitch(turning.key, false)} />
    </>
  );
}
