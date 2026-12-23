"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { FOUNDING, FOUNDING_PRO_MONTHLY, LIMITS, PLAN_NAMES, rupees, type PlanId } from "@/features/billing/plans";
import { COMPANY } from "@/features/company";
import { guestKey, launchDay } from "@/features/launch";
import { appRuleProblem, earliestPriceDay, NOTICE_MAX, noticeProblem, PRICE_NOTICE_DAYS, priceProblem, type AppName, type CompanyFacts } from "@/features/platform";
import { refreshPlatform } from "@/features/platform-live";
import { ago, time } from "@/features/sync/format";
import { istDay } from "@/features/sync/model";
import { useNow } from "@/features/sync/react";
import type { ConsoleSettings } from "@/server/admin/settings";
import { Inp, Seg, SEG_STYLE, Sheet, toast } from "@/ui/vm";
import { PageLink, useCan } from "./can";
import { Confirm, dm } from "./kit";
import { FeatureSwitches } from "./ops";
import { adminCall, useAdminGet } from "./team-live";

/**
 * A20 Settings: what an Admin controls for the website and both phone apps. Every change is checked by
 * the server (server/admin/platform.ts), written to the audit log and live at once.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
type Edit = ConsoleSettings["edit"];
type Open = "launch" | "launch-day" | "guest" | "company" | "prices" | "unplan" | "notice" | "unnotice" | "gateway" | "ungateway" | "payee" | AppName | null;

const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
const at = (day: string, clock = "00:00") => Date.parse(`${day}T${clock}:00+05:30`);
const pretty = (phone: string | null) => (phone && /^\d{10}$/.test(phone) ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone);

// ---------------------------------------------------------------- pieces

function Fact({ k, v, tone }: { k: string; v: ReactNode; tone?: "muted" | "bad" }) {
  return (
    <div className="set-fact">
      <dt className="muted">{k}</dt>
      <dd className={tone === "muted" ? "muted" : undefined} style={tone === "bad" ? { color: "#c21f1f" } : undefined}>{v}</dd>
    </div>
  );
}

function Card({ id, title, note, action, changed, children }: { id: string; title: string; note?: ReactNode; action?: ReactNode; changed?: { at: number; by: string }; children: ReactNode }) {
  return (
    <section id={id} className="card set-card" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`} className="d">{title}</h2>
        {action}
      </header>
      {note && <p className="muted set-note">{note}</p>}
      {children}
      {changed && <p className="hint" style={{ marginTop: 12 }}>Last changed by {changed.by}, {dm(changed.at)} at {time(changed.at)}</p>}
    </section>
  );
}

const EditButton = ({ onClick, children = "Edit", label, danger }: { onClick: () => void; children?: ReactNode; label?: string; danger?: boolean }) => (
  <button type="button" className={`btn ${danger ? "ghost" : "out"} sm`} aria-label={label} onClick={onClick}>
    {children}
  </button>
);

function Field({ label, hint, value, onChange, ...input }: { label: string; hint?: ReactNode; value: string; onChange: (value: string) => void } & Omit<Parameters<typeof Inp>[0], "onChange" | "value" | "ref">) {
  return (
    <label className="lbl">
      {label}
      <Inp {...input} value={value} onChange={(e) => onChange((e.target as HTMLInputElement).value)} style={input.multiline ? { minHeight: 72 } : { height: 48 }} />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** One form in a sheet. `code` asks for a fresh authenticator code; the server's answer shows above the buttons. */
function Form({ title, lead, save, danger, code, problem, onSave, onClose, children }: { title: string; lead?: ReactNode; save: string; danger?: boolean; code?: boolean; problem?: string | null; onSave: (code: string) => Promise<void>; onClose: () => void; children?: ReactNode }) {
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (problem) return setError(problem);
    if (code && digits.length !== 6) return setError("Enter the 6-digit code from your authenticator app");
    setBusy(true);
    setError(null);
    try {
      await onSave(digits);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setDigits("");
      setBusy(false);
    }
  };
  return (
    <form data-form className="set-form" onSubmit={submit} onChange={() => error && setError(null)} noValidate>
      <p className="d" style={{ fontSize: 26 }}>{title}</p>
      {lead && <p className="muted" style={{ fontSize: 15, lineHeight: 1.5 }}>{lead}</p>}
      {children}
      {code && (
        <Field
          label="Code from your authenticator app"
          hint="Every Admin gets an email about this change"
          value={digits}
          onChange={(v) => setDigits(v.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="6 digits"
        />
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="set-buttons">
        <button type="button" className="btn out" onClick={onClose}>Cancel</button>
        <button type="submit" className={`btn ${danger ? "danger" : "signal"}`} data-submit disabled={busy}>{busy ? "Saving" : save}</button>
      </div>
    </form>
  );
}

type Send = (change: Record<string, unknown>, done: string) => Promise<void>;
interface FormProps {
  edit: Edit;
  send: Send;
  onClose: () => void;
}

// ---------------------------------------------------------------- launch

function GuestForm({ send, onClose, codes }: FormProps & { codes: ConsoleSettings["codes"] }) {
  const [who, setWho] = useState("");
  const [name, setName] = useState("");
  return (
    <Form title="Let someone in" lead="They can use the whole website and both apps before you open. A shop owner's staff come in with them" save="Let in" problem={guestKey(who) ? null : "Enter a 10-digit mobile number or an email address"} onClose={onClose} onSave={() => send({ part: "guest", value: { who, name } }, "They can sign in now")}>
      <Field label="Mobile number or email" value={who} onChange={setWho} autoComplete="off" autoCapitalize="none" spellCheck={false} hint={codes.phone ? "The one they sign in with" : "Sign-in codes go by email until WhatsApp is connected, so add their email"} />
      <Field label="Name" value={name} onChange={setName} placeholder="Sri Sai Tiffins, test shop" maxLength={80} />
    </Form>
  );
}

function LaunchDayForm({ edit, send, onClose }: FormProps) {
  const [opened] = useState(() => Date.now());
  const [day, setDay] = useState(edit.launch.day && edit.launch.day > opened ? istDay(edit.launch.day) : "");
  return (
    <Form title="Launch day" lead="Shown on the home page and the pre-registration page. VyapaarMate doesn't open by itself: you open it here on the day" save="Save" onClose={onClose} onSave={() => send({ part: "launch-day", value: day ? at(day) : null }, day ? "Launch day saved" : "No launch day is shown")}>
      <Field label="Day" type="date" min={istDay(opened + DAY)} max={istDay(opened + 365 * DAY)} value={day} onChange={setDay} hint="Leave it empty to say only that it opens soon" />
      {day && <button type="button" className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setDay("")}>Clear the day</button>}
    </Form>
  );
}

// ---------------------------------------------------------------- company details

const COMPANY_GROUPS: { title: string; fields: { key: keyof CompanyFacts; label: string; hint?: string; placeholder?: string; kind?: "tel" | "email" | "area" }[] }[] = [
  {
    title: "On invoices and legal pages",
    fields: [
      { key: "gstin", label: "GSTIN", hint: "Tax invoices and online payments open once this is set", placeholder: "37ABCDE1234F1Z5" },
      { key: "cin", label: "CIN", placeholder: "U72900KA2020PTC123456" },
      { key: "office", label: "Registered office", kind: "area" },
      { key: "courtsCity", label: "City for court cases", hint: "Named in the terms and the seller agreement" }
    ]
  },
  {
    title: "How people reach you",
    fields: [
      { key: "email", label: "Email", kind: "email" },
      { key: "phone", label: "Phone", kind: "tel", placeholder: "98765 43210" },
      { key: "supportPhone", label: "Support line for shops", hint: "Hours can follow the number, like 98765 43210, 9 am to 9 pm" }
    ]
  },
  {
    title: "Grievance officer",
    fields: [
      { key: "grievanceName", label: "Name", hint: "The law asks for a named officer on the complaints page" },
      { key: "grievanceEmail", label: "Email", kind: "email" },
      { key: "grievancePhone", label: "Phone", kind: "tel" }
    ]
  }
];

function CompanyForm({ edit, send, onClose }: FormProps) {
  const [value, setValue] = useState(() => Object.fromEntries(Object.entries(edit.company).map(([k, v]) => [k, v ?? ""])) as Record<keyof CompanyFacts, string>);
  const changed = Object.fromEntries(Object.entries(value).filter(([k, v]) => v.trim() !== (edit.company[k as keyof CompanyFacts] ?? "")));
  return (
    <Form title="Company details" lead="Shown on the website, in both apps, on invoices and in emails. An empty field is left out" save="Save" problem={Object.keys(changed).length ? null : "Nothing changed yet"} onClose={onClose} onSave={() => send({ part: "company", value: changed }, "Company details saved")}>
      {COMPANY_GROUPS.map((group) => (
        <fieldset key={group.title}>
          <legend className="d">{group.title}</legend>
          {group.fields.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint} placeholder={f.placeholder} multiline={f.kind === "area"} rows={2} type={f.kind === "email" ? "email" : "text"} inputMode={f.kind === "tel" ? "tel" : undefined} value={value[f.key]} onChange={(v) => setValue({ ...value, [f.key]: v })} />
          ))}
        </fieldset>
      ))}
    </Form>
  );
}

// ---------------------------------------------------------------- plan prices

const paise = (text: string) => (/^\d{1,4}$/.test(text.trim()) ? Number(text) * 100 : 0);

function PricesForm({ edit, send, onClose }: FormProps) {
  const [opened] = useState(() => Date.now());
  const now = useNow(60_000) || opened;
  const current = { growth: edit.prices.growth, pro: edit.prices.pro };
  const [growth, setGrowth] = useState(String(current.growth / 100));
  const [pro, setPro] = useState(String(current.pro / 100));
  const [day, setDay] = useState<string | null>(null);
  const wanted = { growth: paise(growth), pro: paise(pro) };
  const earliest = earliestPriceDay(current, wanted, now);
  const from = day && at(day) >= earliest ? at(day) : earliest;
  const rises = wanted.growth > current.growth || wanted.pro > current.pro;
  const problem = priceProblem(current, { ...wanted, from }, now, FOUNDING_PRO_MONTHLY);
  const line = (price: number) => (price ? `${rupees(price * 10)} a year. With GST ${rupees(Math.round(price * 1.18))} a month` : "Whole rupees");
  return (
    <Form title="Change plan prices" lead="Before 18% GST. A year always costs ten months, and shops with the locked Founding price keep it" save="Set prices" problem={problem} onClose={onClose} onSave={() => send({ part: "prices", value: { ...wanted, from } }, from > now ? `New prices start on ${longDay.format(from)}` : "New prices are live")}>
      <div className="set-pair">
        <Field label="Growth, a month" hint={line(wanted.growth)} pre={<b>₹</b>} inputMode="numeric" value={growth} onChange={setGrowth} />
        <Field label="Pro, a month" hint={line(wanted.pro)} pre={<b>₹</b>} inputMode="numeric" value={pro} onChange={setPro} />
      </div>
      <Field
        label="Starts on"
        type="date"
        min={istDay(earliest)}
        max={istDay(now + 365 * DAY)}
        value={istDay(from)}
        onChange={setDay}
        hint={rises ? `Shops are promised ${PRICE_NOTICE_DAYS} days' notice before a price goes up, so ${longDay.format(earliest)} is the earliest` : "A lower price can start today"}
      />
      <p className="hint">Shops on a paid plan are told now. Time they have paid for doesn&apos;t change; the new price applies from their next renewal</p>
    </Form>
  );
}

// ---------------------------------------------------------------- phone apps and notice

const APPS: { app: AppName; name: string; who: string }[] = [
  { app: "customer", name: "VyapaarMate", who: "customers" },
  { app: "business", name: "VyapaarMate Business", who: "shops" }
];

function AppForm({ edit, send, onClose, app }: FormProps & { app: AppName }) {
  const { name, who } = APPS.find((a) => a.app === app)!;
  const [min, setMin] = useState(edit.apps[app].min);
  const [link, setLink] = useState(edit.apps[app].link ?? "");
  const rule = { min: min.trim(), link: link.trim() || null };
  return (
    <Form title={`${name} app`} save="Save" problem={appRuleProblem(rule)} onClose={onClose} onSave={() => send({ part: "app", app, value: rule }, `${name} app saved`)}>
      <Field label="Oldest version that still works" inputMode="decimal" value={min} onChange={setMin} hint={`The newest is ${edit.release}. On anything older than this, ${who} are asked to update before they can go on`} />
      <Field label="Where to download it" type="url" inputMode="url" placeholder="https://" value={link} onChange={setLink} hint="The update screen and the website's download button open this. Empty means Google Play, so the app must be listed there first" />
    </Form>
  );
}

const AUDIENCES = ["both", "customer", "business"] as const;
const AUDIENCE_NAME = { both: "Everyone", customer: "Customers", business: "Businesses" };

function NoticeForm({ edit, send, onClose }: FormProps) {
  const [opened] = useState(() => Date.now());
  const now = useNow(60_000) || opened;
  const [text, setText] = useState(edit.notice?.text ?? "");
  const [to, setTo] = useState<(typeof AUDIENCES)[number]>(edit.notice?.to ?? "both");
  const [day, setDay] = useState(() => istDay(edit.notice?.until ?? Date.now() + DAY));
  const [clock, setClock] = useState(() => (edit.notice ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }).format(edit.notice.until) : "21:00"));
  const until = at(day, clock);
  return (
    <Form title="Notice in the apps" lead="A line at the top of the apps and the web console until it ends. People can hide it" save="Show notice" problem={noticeProblem({ text, until }, now)} onClose={onClose} onSave={() => send({ part: "notice", value: { text, to, until } }, "Notice is up")}>
      <Field label="Notice" multiline rows={3} maxLength={NOTICE_MAX} placeholder="For example: UPI apps are slow today, check your bank before asking a customer to pay again" value={text} onChange={setText} hint={`${text.length} of ${NOTICE_MAX} letters`} />
      <div className="lbl">
        Who sees it
        <Seg label="Who sees it" items={AUDIENCES.map((a) => AUDIENCE_NAME[a])} index={AUDIENCES.indexOf(to)} onChange={(i) => setTo(AUDIENCES[i])} {...SEG_STYLE} />
      </div>
      <div className="set-pair">
        <Field label="Until" type="date" min={istDay(now)} max={istDay(now + 60 * DAY)} value={day} onChange={setDay} />
        <Field label="Time" type="time" value={clock} onChange={setClock} />
      </div>
    </Form>
  );
}

// ---------------------------------------------------------------- getting paid

function GatewayForm({ edit, send, onClose, webhook }: FormProps & { webhook: string }) {
  const [appId, setAppId] = useState("");
  const [secret, setSecret] = useState("");
  return (
    <Form
      title={edit.gateway ? "Change Cashfree keys" : "Add Cashfree keys"}
      lead="From Cashfree, Developers, API keys. We check them with Cashfree, store them locked and never show them again"
      save="Check and save"
      code
      problem={appId.trim() && secret.trim() ? null : "Paste both the App ID and the secret key"}
      onClose={onClose}
      onSave={(code) => send({ part: "gateway", value: { appId, secret }, code }, "Cashfree keys saved")}
    >
      <Field label="App ID" value={appId} onChange={setAppId} autoComplete="off" spellCheck={false} />
      <Field label="Secret key" type="password" value={secret} onChange={setSecret} autoComplete="new-password" spellCheck={false} />
      {edit.gateway && <p className="hint">Use keys of the same Cashfree account. AutoPay set up on another account can&apos;t be charged from a new one</p>}
      <p className="hint" style={{ overflowWrap: "anywhere" }}>In Cashfree, add {webhook} under Payment Gateway webhooks and Subscriptions webhooks</p>
    </Form>
  );
}

function PayeeForm({ edit, send, onClose }: FormProps) {
  const p = edit.payee;
  const [value, setValue] = useState({ upi: p.upi ?? "", name: p.name ?? "", bankAccount: p.bankAccount ?? "", ifsc: p.ifsc ?? "", bankName: p.bankName ?? "", phone: p.phone ?? "" });
  const set = (key: keyof typeof value) => (v: string) => setValue({ ...value, [key]: v });
  return (
    <Form title="Where shops pay you directly" lead="Shops see this on Plan and billing and send you the payment's reference" save="Save" code onClose={onClose} onSave={(code) => send({ part: "payee", value, code }, "Payout account saved")}>
      <Field label="UPI ID" placeholder="name@bank" value={value.upi} onChange={set("upi")} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      <Field label="Name on the account" placeholder={COMPANY.legalName} value={value.name} onChange={set("name")} />
      <div className="set-pair">
        <Field label="Bank account number" inputMode="numeric" value={value.bankAccount} onChange={set("bankAccount")} autoComplete="off" />
        <Field label="IFSC" value={value.ifsc} onChange={(v) => set("ifsc")(v.toUpperCase())} autoComplete="off" />
      </div>
      <div className="set-pair">
        <Field label="Bank" value={value.bankName} onChange={set("bankName")} />
        <Field label="Phone for payment questions" inputMode="tel" value={value.phone} onChange={set("phone")} />
      </div>
    </Form>
  );
}

// ---------------------------------------------------------------- the page

const count = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-IN") : "Unlimited");
const PLANS: PlanId[] = ["free", "growth", "pro"];

export function SettingsBoard() {
  const { data, error, reload } = useAdminGet<ConsoleSettings>("/api/v2/admin/settings", 60_000);
  const now = useNow(30_000);
  const can = useCan();
  // VyapaarMate's own payment keys and payout details stay with Admins.
  const keys = can("platform.payments");
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const send: Send = async (change, done) => {
    await adminCall("/api/v2/admin/settings", "POST", change);
    toast(done, { tone: "ok" });
    reload();
    void refreshPlatform(true);
  };
  if (!data) return <p className="muted" role={error ? "alert" : undefined} style={{ fontSize: 15, marginTop: 16 }}>{error ?? "Loading"}</p>;

  const { edit } = data;
  const { changed, company } = edit;
  const when = (t: number | null) => (!t ? "None yet" : now && now - t < 6 * HOUR ? ago(t, now) : `${dm(t)}, ${time(t)}`);
  const fact = (key: keyof CompanyFacts) => company[key] ?? "Not set";
  const mute = (key: keyof CompanyFacts) => (company[key] ? undefined : ("muted" as const));
  const officer = [company.grievanceName, company.grievanceEmail, pretty(company.grievancePhone)].filter(Boolean).join(", ");
  const own = data.shops.active ? `, ${data.shops.active} on their own Cashfree${data.shops.onboarding ? `, ${data.shops.onboarding} setting up` : ""}` : data.shops.onboarding ? `, ${data.shops.onboarding} setting up their own Cashfree` : "";
  const codes = data.codes.phone && data.codes.email ? "WhatsApp and email" : data.codes.phone ? "WhatsApp only" : data.codes.email ? "Email only" : "Nowhere, sign-in is blocked";
  const cashfree = data.plans.gateway === "sandbox" ? "Off, no Cashfree keys yet" : !data.plans.keys ? "Keys missing" : data.plans.live ? "On, live payments" : "On, Cashfree's test account";
  const sheet = (key: Open, label: string, body: ReactNode) => (
    <Sheet open={open === key} onClose={close} label={label} dialog>
      {body}
    </Sheet>
  );
  const props = { edit, send, onClose: close };
  const flip = (to: boolean) => {
    close();
    void send({ part: "launch", open: to }, to ? "VyapaarMate is open to everyone" : "VyapaarMate is closed to the public").catch((e: Error) => toast(e.message, { tone: "bad" }));
  };

  return (
    <>
      <div className="set-cols">
        <div>
          <Card
            id="launch"
            title="Launch"
            note={edit.launch.open ? "Open: everyone can use the website and both apps" : "Closed: visitors see the landing pages, the legal pages and pre-registration. Your team and the people below use everything"}
            changed={changed.launch}
            action={can("platform.launch") && (edit.launch.open ? <EditButton onClick={() => setOpen("launch")} danger>Close to the public</EditButton> : <button type="button" className="btn signal sm" onClick={() => setOpen("launch")}>Open to everyone</button>)}
          >
            {!edit.launch.open && (
              <>
                <div className="set-row">
                  <div>
                    <b>Launch day</b>
                    <p className="muted">{(now && launchDay(edit.launch.day, now)) || "Not told, pages say it opens soon"}</p>
                  </div>
                  {can("platform.launch") && <EditButton onClick={() => setOpen("launch-day")} label="Edit the launch day" />}
                </div>
                <div className="set-row">
                  <div>
                    <b>Let in before launch</b>
                    <p className="muted">{!can("platform.launch") ? "Shown to those whose role covers the launch" : edit.launch.guests.length ? "They sign in at vyapaarmate.com/invited or in the apps" : "Only your team. Add yourself and your test shops to use the apps"}</p>
                  </div>
                  {can("platform.launch") && <EditButton onClick={() => setOpen("guest")}>Let someone in</EditButton>}
                </div>
                {edit.launch.guests.length > 0 && (
                  <ul className="set-guests">
                    {edit.launch.guests.map((guest) => (
                      <li key={guest.who}>
                        <span>
                          <span className="num" translate="no">{pretty(guest.who)}</span>
                          {guest.name && <span className="muted">{guest.name}</span>}
                        </span>
                        {can("platform.launch") && (
                          <EditButton danger label={`Remove ${guest.who}`} onClick={() => void send({ part: "unguest", who: guest.who }, `${guest.name || pretty(guest.who)} can't come in any more`).catch((e: Error) => toast(e.message, { tone: "bad" }))}>
                            Remove
                          </EditButton>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            <p style={{ marginTop: 12, fontSize: 15 }}>
              <PageLink href="/admin/pre-registrations">See who pre-registered</PageLink>
            </p>
          </Card>

          <Card id="switches" title="On and off" note="For every shop and customer at once, in the apps and on the web">
            <FeatureSwitches />
          </Card>

          <Card
            id="notice"
            title="Notice in the apps"
            changed={changed.notice}
            action={can("platform.notice") && (edit.notice ? <span className="set-actions"><EditButton onClick={() => setOpen("unnotice")} danger>Take down</EditButton><EditButton onClick={() => setOpen("notice")} label="Edit the notice" /></span> : <EditButton onClick={() => setOpen("notice")}>Write a notice</EditButton>)}
          >
            {edit.notice ? (
              <>
                <p className="notice-bar" style={{ borderRadius: 10, justifyContent: "flex-start", marginTop: 12 }}>{edit.notice.text}</p>
                <p className="muted set-note">{AUDIENCE_NAME[edit.notice.to]}, until {dm(edit.notice.until)} at {time(edit.notice.until)}</p>
              </>
            ) : (
              <p className="muted set-note">Nothing is showing. Use it for a payment problem, planned work or a holiday</p>
            )}
          </Card>

          <Card id="apps" title="Phone apps" note={`The newest version is ${edit.release}`} changed={changed.apps}>
            {APPS.map(({ app, name }) => (
              <div key={app} className="set-row">
                <div>
                  <b>{name}</b>
                  <p className="muted">Works from {edit.apps[app].min} on. Updates from {edit.apps[app].link ? <a href={edit.apps[app].link} target="_blank" rel="noopener noreferrer">your link</a> : "Google Play"}</p>
                </div>
                {can("platform.apps") && <EditButton onClick={() => setOpen(app)} label={`Edit ${name} app`} />}
              </div>
            ))}
          </Card>

          <Card id="prices" title="Plans and prices" changed={changed.prices} action={can("platform.prices") && <EditButton onClick={() => setOpen("prices")}>Change prices</EditButton>}>
            {edit.prices.next && (
              <div className="set-row" style={{ borderTop: 0 }}>
                <div>
                  <b>From {longDay.format(edit.prices.next.from)}</b>
                  <p className="muted">Growth {rupees(edit.prices.next.growth)} and Pro {rupees(edit.prices.next.pro)} a month. Shops have been told</p>
                </div>
                {can("platform.prices") && <EditButton onClick={() => setOpen("unplan")} danger>Call off</EditButton>}
              </div>
            )}
            <div style={{ overflowX: "auto", marginTop: 8 }}>
              <table className="tbl">
                <thead><tr><th>Plan</th><th style={{ textAlign: "right" }}>Monthly</th><th style={{ textAlign: "right" }}>Yearly</th><th style={{ textAlign: "right" }}>Orders a month</th><th style={{ textAlign: "right" }}>Mitra questions</th></tr></thead>
                <tbody>
                  {PLANS.map((plan) => {
                    const month = plan === "free" ? 0 : edit.prices[plan];
                    return (
                      <tr key={plan}>
                        <td><b>{PLAN_NAMES[plan]}</b></td>
                        <td className="num" style={{ textAlign: "right" }}>{rupees(month)}</td>
                        <td className="num" style={{ textAlign: "right" }}>{rupees(month * 10)}</td>
                        <td style={{ textAlign: "right" }}>{count(LIMITS[plan].ordersPerMonth)}</td>
                        <td style={{ textAlign: "right" }}>{count(LIMITS[plan].mitraQuestions)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Before 18% GST. The {FOUNDING.seats} Founding shops get Pro free for {FOUNDING.months} months, then {rupees(FOUNDING_PRO_MONTHLY)} a month locked for {FOUNDING.lockMonths} months</p>
          </Card>
        </div>

        <div>
          <Card id="company" title="Company details" changed={changed.company} action={can("platform.company") && <EditButton onClick={() => setOpen("company")} label="Edit company details" />}>
            <dl>
              <Fact k="Legal name" v={COMPANY.legalName} />
              <Fact k="GSTIN" v={company.gstin ?? "Not set, shops can't pay online yet"} tone={company.gstin ? undefined : "bad"} />
              <Fact k="CIN" v={fact("cin")} tone={mute("cin")} />
              <Fact k="Registered office" v={fact("office")} tone={mute("office")} />
              <Fact k="Email" v={fact("email")} tone={mute("email")} />
              <Fact k="Phone" v={pretty(company.phone) ?? "Not set"} tone={mute("phone")} />
              <Fact k="Support line for shops" v={pretty(company.supportPhone) ?? "Not set"} tone={mute("supportPhone")} />
              <Fact k="Grievance officer" v={officer || "Not set, the law asks for one"} tone={officer ? undefined : "bad"} />
              <Fact k="City for court cases" v={fact("courtsCity")} tone={mute("courtsCity")} />
            </dl>
          </Card>

          <Card
            id="gateway"
            title="Online payments"
            note="Plans, AutoPay and balance top-ups that shops pay you through Cashfree"
            changed={changed.gateway}
            action={keys && <span className="set-actions">{edit.gateway && <EditButton onClick={() => setOpen("ungateway")} danger>Remove</EditButton>}<EditButton onClick={() => setOpen("gateway")}>{edit.gateway ? "Change keys" : "Add keys"}</EditButton></span>}
          >
            <dl>
              <Fact k="Cashfree" v={cashfree} tone={data.plans.keys ? undefined : "bad"} />
              {edit.gateway && <Fact k="App ID" v={`Ends in ${edit.gateway.end}`} />}
              <Fact
                k="Webhook address"
                v={
                  <>
                    {data.plans.webhook}{" "}
                    <button type="button" className="set-copy" onClick={() => void navigator.clipboard.writeText(data.plans.webhook).then(() => toast("Copied", { tone: "ok" }), () => toast("Copy it by hand", { tone: "info" }))}>
                      Copy
                    </button>
                  </>
                }
              />
              <Fact k="Last word from Cashfree" v={when(data.plans.lastWebhook)} tone={data.plans.lastWebhook ? undefined : "muted"} />
              <Fact k="Tax invoices" v={data.invoices ? "Ready" : "Held until the GSTIN is set"} tone={data.invoices ? undefined : "bad"} />
            </dl>
          </Card>

          <Card id="payee" title="Paid to you directly" note="Where a shop sends money by UPI or bank transfer" changed={changed.payee} action={keys && <EditButton onClick={() => setOpen("payee")} label="Edit where shops pay you" />}>
            <dl>
              <Fact k="UPI ID" v={edit.payee.upi ?? "Not set"} tone={edit.payee.upi ? undefined : "muted"} />
              <Fact k="Bank account" v={edit.payee.bankAccount && edit.payee.ifsc ? `${edit.payee.bankAccount}, ${edit.payee.ifsc}${edit.payee.bankName ? `, ${edit.payee.bankName}` : ""}` : "Not set"} tone={edit.payee.bankAccount ? undefined : "muted"} />
              <Fact k="Name on the account" v={edit.payee.name ?? COMPANY.legalName} />
              {edit.payee.phone && <Fact k="Phone for payment questions" v={pretty(edit.payee.phone)} />}
            </dl>
          </Card>

          <Card id="connections" title="Connections" note="Set up on the server, not here">
            <dl>
              <Fact k="WhatsApp" v={data.whatsapp ? "Connected" : "Not connected, messages don't go out"} tone={data.whatsapp ? undefined : "bad"} />
              <Fact k="Email" v={data.email ? "Connected" : "Not connected, emails don't go out"} tone={data.email ? undefined : "bad"} />
              <Fact k="Sign-in codes go by" v={codes} tone={data.codes.phone || data.codes.email ? undefined : "bad"} />
              <Fact k="Customers pay shops" v={`Straight to each shop's UPI ID${own}`} />
              <Fact k="Last word from a shop's Cashfree" v={when(data.shops.lastWebhook)} tone={data.shops.lastWebhook ? undefined : "muted"} />
              {data.keyRotation && <Fact k="Locked keys" v="Moving to a new encryption key" />}
            </dl>
          </Card>
        </div>
      </div>

      <Confirm
        open={open === "launch"}
        onClose={close}
        title={edit.launch.open ? "Close VyapaarMate to the public" : "Open VyapaarMate to everyone"}
        body={
          edit.launch.open
            ? "Shops and customers can't sign in, order or use the apps until you open again, except the people you let in. Orders already placed stay saved"
            : "The whole website and both apps work for everyone from now, and pre-registration ends. The people who pre-registered are not told by themselves: message them from Pre-registrations"
        }
        confirm={edit.launch.open ? "Close" : "Open"}
        tone={edit.launch.open ? "danger" : "signal"}
        onConfirm={() => flip(!edit.launch.open)}
      />
      {sheet("launch-day", "Launch day", <LaunchDayForm {...props} />)}
      {sheet("guest", "Let someone in", <GuestForm {...props} codes={data.codes} />)}
      {sheet("company", "Company details", <CompanyForm {...props} />)}
      {sheet("prices", "Change plan prices", <PricesForm {...props} />)}
      {sheet("unplan", "Call off the price change", <Form title="Call off the price change?" lead="Prices stay as they are now, and shops on a paid plan are told" save="Call it off" danger onClose={close} onSave={() => send({ part: "prices", value: null }, "Price change called off")} />)}
      {sheet("customer", "VyapaarMate app", <AppForm {...props} app="customer" />)}
      {sheet("business", "VyapaarMate Business app", <AppForm {...props} app="business" />)}
      {sheet("notice", "Notice in the apps", <NoticeForm {...props} />)}
      {sheet("unnotice", "Take the notice down", <Form title="Take the notice down?" lead="It goes from the apps and the web within a few minutes" save="Take down" danger onClose={close} onSave={() => send({ part: "notice", value: null }, "Notice taken down")} />)}
      {sheet("gateway", "Cashfree keys", <GatewayForm {...props} webhook={data.plans.webhook} />)}
      {sheet("ungateway", "Remove Cashfree keys", <Form title="Remove Cashfree keys?" lead="Shops can't pay online and AutoPay isn't charged until you add keys again. Direct payments still work" save="Remove" danger code onClose={close} onSave={(code) => send({ part: "gateway", value: null, code }, "Cashfree keys removed")} />)}
      {sheet("payee", "Where shops pay you directly", <PayeeForm {...props} />)}
    </>
  );
}
