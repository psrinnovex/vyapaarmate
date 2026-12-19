"use client";

import Link from "@/ui/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cleanPhone, phonePattern } from "@/features/sync/model";
import { COMPLAINT_ABOUT, type ComplaintAbout } from "@/features/support/intake";
import { Icon, Inp, Otp, Tick } from "@/ui/vm";
import { typedMobile } from "@/screens/join/parts/checks";

type Rules<K extends string> = Record<K, (value: string, all: Record<K, string>) => string | null>;

/**
 * A small form helper: values, errors shown after a field is left or on submit, and the first
 * wrong field focused on submit.
 */
function useFields<K extends string>(initial: Record<K, string>, rules: Rules<K>) {
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({});
  const refs = useRef<Partial<Record<K, HTMLElement | null>>>({});
  const errorOf = (k: K) => rules[k](values[k], values);
  const field = (k: K) => {
    const error = touched[k] ? errorOf(k) : null;
    return {
      error,
      props: {
      value: values[k],
      invalid: !!error,
      ref: (el: HTMLElement | null) => {
        refs.current[k] = el;
      },
      onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value })),
      onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
      "aria-describedby": error ? `${k}-error` : undefined
      }
    };
  };
  const set = (k: K, value: string) => setValues((v) => ({ ...v, [k]: value }));
  const check = () => {
    const keys = Object.keys(rules) as K[];
    setTouched(Object.fromEntries(keys.map((k) => [k, true])) as Record<K, boolean>);
    const bad = keys.find((k) => errorOf(k));
    if (bad) {
      refs.current[bad]?.focus();
      return false;
    }
    return true;
  };
  const reset = () => {
    setValues(initial);
    setTouched({});
  };
  return { values, field, set, check, reset };
}

function FieldError({ id, error }: { id: string; error: string | null }) {
  if (!error) return null;
  return (
    <p className="field-error" role="alert" id={`${id}-error`}>
      {error}
    </p>
  );
}

const phoneRule = (v: string) => {
  if (!v.trim()) return "Enter your mobile number.";
  return phonePattern.test(cleanPhone(v).replace(/^0/, "")) ? null : "Enter a 10-digit Indian mobile number, like 98765 43210.";
};
const pretty = (v: string) => {
  const d = cleanPhone(v).replace(/^0/, "");
  return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
};
/** Sends a form to the team: busy while it goes, and the server's refusal shown under the button. */
function useSend() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (path: string, payload: unknown): Promise<string | null> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = (await res.json().catch(() => ({}))) as { ticket?: string; error?: string };
      if (!res.ok || !data.ticket) {
        setError(data.error ?? "That didn't send. Try again in a moment.");
        return null;
      }
      return data.ticket;
    } catch {
      setError("That didn't send. Check your internet and try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, send };
}

function Done({ title, children, again }: { title: string; children: ReactNode; again: () => void }) {
  const heading = useRef<HTMLParagraphElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="panel s-success" style={{ padding: 24, marginTop: 18 }} role="status">
      <p ref={heading} tabIndex={-1} className="d" style={{ fontSize: 28, display: "flex", gap: 10, alignItems: "center" }}>
        <Icon name="check" size={24} style={{ color: "#06702a" }} />
        {title}
      </p>
      <div style={{ fontSize: 17, marginTop: 10, display: "grid", gap: 8 }}>{children}</div>
      <button type="button" className="btn out" style={{ marginTop: 16 }} onClick={again}>
        Start again
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- W08 contact */
export function ContactForm() {
  const f = useFields(
    { name: "", phone: "", email: "", shop: "", message: "" },
    {
      name: (v) => (v.trim().length < 2 ? "Enter your name." : null),
      phone: phoneRule,
      email: (v) => (!v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? null : "Enter an email like name@example.com, or leave it empty."),
      shop: () => null,
      message: (v) => (v.trim().length < 10 ? "Tell us a little more: at least 10 characters." : null)
    }
  );
  const [agree, setAgree] = useState(false);
  const [agreeError, setAgreeError] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const { busy, error, send } = useSend();
  const submit = async () => {
    const ok = f.check();
    setAgreeError(!agree);
    if (!ok) return;
    if (!agree) {
      document.getElementById("contact-agree")?.focus();
      return;
    }
    if (busy) return;
    const ticket = await send("/api/v2/intake/contact", { ...f.values, phone: cleanPhone(f.values.phone).replace(/^0/, "") });
    if (ticket) setSent(ticket);
  };
  if (sent)
    return (
      <Done
        title="Message received"
        again={() => {
          f.reset();
          setAgree(false);
          setSent(null);
        }}
      >
        <p>
          Thanks, {f.values.name.trim().split(" ")[0]}. We reply within one working day, on WhatsApp to {pretty(f.values.phone)}
          {f.values.email.trim() ? ` or by email to ${f.values.email.trim()}` : ""}.
        </p>
        <p>
          Reference <b className="num">{sent}</b>
        </p>
      </Done>
    );
  const name = f.field("name");
  const phone = f.field("phone");
  const email = f.field("email");
  const shop = f.field("shop");
  const message = f.field("message");
  return (
    <div data-form>
      <div className="s-grid2" style={{ marginTop: 18 }}>
        <label className="lbl">
          Your name
          <Inp {...name.props} autoComplete="name" required style={{ height: 48, gap: 8 }} />
          <FieldError id="name" error={name.error} />
        </label>
        <label className="lbl">
          Mobile number
          <Inp {...phone.props} onChange={(e) => f.set("phone", typedMobile(e.target.value))} placeholder="98765 43210" type="tel" inputMode="tel" autoComplete="tel-national" required style={{ height: 48, gap: 8 }} pre={<span style={{ fontWeight: 600, paddingRight: 10, borderRight: "1px solid #dfe3dc" }}>+91</span>} />
          <FieldError id="phone" error={phone.error} />
        </label>
        <label className="lbl">
          Email
          <Inp {...email.props} type="email" inputMode="email" autoComplete="email" style={{ height: 48, gap: 8 }} />
          <FieldError id="email" error={email.error} />
        </label>
        <label className="lbl">
          Shop name (if any)
          <Inp {...shop.props} type="text" autoComplete="organization" style={{ height: 48, gap: 8 }} />
        </label>
      </div>
      <label className="lbl" style={{ marginTop: 14 }}>
        How can we help?
        <Inp {...message.props} multiline required style={{ height: 120, alignItems: "flex-start" }} />
        <FieldError id="message" error={message.error} />
      </label>
      <span id="contact-agree" tabIndex={-1} style={{ display: "block", marginTop: 14, outline: "none" }}>
        <Tick
          on={agree}
          onChange={(on) => {
            setAgree(on);
            if (on) setAgreeError(false);
          }}
        >
          <span>
            You can contact me about this message. I&apos;ve read the <Link href="/privacy">Privacy notice</Link>.
          </span>
        </Tick>
      </span>
      {agreeError && (
        <p className="field-error" role="alert" style={{ marginTop: 6 }}>
          Tick this so we can reply to you.
        </p>
      )}
      {error && (
        <p className="field-error" role="alert" style={{ marginTop: 14 }}>
          {error}
        </p>
      )}
      <button className={`btn signal lg${busy ? " busy" : ""}`} style={{ marginTop: 18 }} type="button" data-submit onClick={submit} aria-busy={busy}>
        Send message
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- W18 complaint */

export function ComplaintForm() {
  const f = useFields(
    { about: COMPLAINT_ABOUT[0] as string, order: "", phone: "", what: "" },
    {
      about: () => null,
      order: () => null,
      phone: phoneRule,
      what: (v) => (v.trim().length < 10 ? "Tell us what happened: at least 10 characters." : null)
    }
  );
  const [ticket, setTicket] = useState<string | null>(null);
  const { busy, error, send } = useSend();
  const submit = async () => {
    if (!f.check() || busy) return;
    const sent = await send("/api/v2/intake/complaint", { about: f.values.about as ComplaintAbout, order: f.values.order, phone: cleanPhone(f.values.phone).replace(/^0/, ""), what: f.values.what });
    if (sent) setTicket(sent);
  };
  if (ticket)
    return (
      <Done
        title={`Ticket ${ticket}`}
        again={() => {
          f.reset();
          setTicket(null);
        }}
      >
        <p>
          {f.values.about} complaint{f.values.order.trim() ? ` about ${f.values.order.trim()}` : ""}. We reply within 24 hours and resolve within 15 days at most.
        </p>
        <p>Our reply goes to {pretty(f.values.phone)} on WhatsApp. Keep the ticket number to ask about it.</p>
      </Done>
    );
  const order = f.field("order");
  const phone = f.field("phone");
  const what = f.field("what");
  return (
    <div data-form>
      <label className="lbl" style={{ marginTop: 20 }}>
        About
        <span className="inp" style={{ height: 48, gap: 8 }}>
          <select className="s-select" value={f.values.about} onChange={(e) => f.set("about", e.target.value)}>
            {COMPLAINT_ABOUT.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <span className="muted" style={{ fontSize: 14, pointerEvents: "none" }} aria-hidden>
            Change
          </span>
        </span>
      </label>
      <label className="lbl" style={{ marginTop: 14 }}>
        Order token and shop, if any
        <Inp {...order.props} placeholder="#142, Sri Sai Tiffins" type="text" style={{ height: 48, gap: 8 }} />
      </label>
      <label className="lbl" style={{ marginTop: 14 }}>
        Your mobile number
        <Inp {...phone.props}
          onChange={(e) => f.set("phone", typedMobile(e.target.value))}
          placeholder="98765 43210"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required
          style={{ height: 48, gap: 8 }}
          pre={<span style={{ fontWeight: 600, paddingRight: 10, borderRight: "1px solid #dfe3dc" }}>+91</span>}
        />
        <FieldError id="phone" error={phone.error} />
      </label>
      <label className="lbl" style={{ marginTop: 14 }}>
        What happened?
        <Inp {...what.props} multiline required style={{ height: 120, alignItems: "flex-start" }} />
        <FieldError id="what" error={what.error} />
      </label>
      {error && (
        <p className="field-error" role="alert" style={{ marginTop: 14 }}>
          {error}
        </p>
      )}
      <button className={`btn signal lg${busy ? " busy" : ""}`} style={{ marginTop: 18 }} type="button" data-submit onClick={submit} aria-busy={busy}>
        Send complaint
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- W19 delete account */

type Plan = { ticket: string; role: "customer" | "owner" | "staff"; name: string; businesses: { id: string; name: string }[]; team: string | null; blocked: string | null };

const emailRule = (v: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? null : "Enter an email like name@example.com");

/** Posts to the deletion API; answers the body, or throws the server's reason. */
async function ask<T>(path: string, payload: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v2/account/delete${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  } catch {
    throw new Error("That didn't go through, so check your internet and try again");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "That didn't work, so try again in a moment");
  return data;
}

/** What deleting does for this account, as the server worked it out. */
function Consequences({ plan }: { plan: Plan }) {
  const items =
    plan.role === "owner"
      ? [
          plan.businesses.length ? `${plan.businesses.map((b) => b.name).join(", ")} ${plan.businesses.length === 1 ? "closes" : "close"} and ${plan.businesses.length === 1 ? "leaves" : "leave"} the VyapaarMate apps and website` : "You have no open business, so only your sign-in goes",
          "Your plan and UPI AutoPay stop, with no charge after today",
          "Payment keys are removed, and your staff leave the team",
          "Bills, payments and GST invoices stay as tax law requires"
        ]
      : plan.role === "staff"
        ? [`You leave ${plan.team ?? "your business"}'s team`, "Your sign-in is deleted on every device", "Bills you made stay with the business"]
        : ["Your profile, saved shops and consent choices are deleted", "Shops stop sending you updates and offers", "Bills for past orders stay with the shops, without your login"];
  return (
    <ul style={{ fontSize: 16, margin: "10px 0 0", paddingLeft: 20, display: "grid", gap: 4 }}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/** W19: a code to the phone or email on the account, what deleting does, then deletion at once. */
export function DeleteAccount() {
  const [routes, setRoutes] = useState<{ phone: boolean; email: boolean } | null>(null);
  const [byEmail, setByEmail] = useState(false);
  const f = useFields({ to: "" }, { to: (v) => (byEmail ? emailRule(v) : phoneRule(v)) });
  const [step, setStep] = useState<"to" | "code" | "confirm" | "done">("to");
  const [sent, setSent] = useState<{ otpId: string; devCode?: string } | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeKey, setCodeKey] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/api/v2/auth/code")
      .then((res) => res.json() as Promise<{ phone: boolean; email: boolean }>)
      .then((r) => {
        if (!live) return;
        setRoutes(r);
        setByEmail(!r.phone && r.email);
      })
      .catch(() => live && setRoutes({ phone: true, email: false }));
    return () => {
      live = false;
    };
  }, []);

  const contact = () => (byEmail ? { email: f.values.to.trim().toLowerCase() } : { phone: cleanPhone(f.values.to).replace(/^0/, "") });
  const shown = byEmail ? f.values.to.trim().toLowerCase() : pretty(f.values.to);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work, so try again in a moment");
    } finally {
      setBusy(false);
    }
  };
  const sendCode = () => {
    if (!f.check()) return;
    void run(async () => {
      setSent(await ask<{ otpId: string; devCode?: string }>("/code", contact()));
      setCodeKey((k) => k + 1);
      setStep("code");
    });
  };
  const checkCode = (code: string) =>
    void run(async () => {
      if (!sent) return;
      setPlan(await ask<Plan>("/check", { ...contact(), otpId: sent.otpId, code }));
      setStep("confirm");
    });
  const remove = () =>
    void run(async () => {
      if (!plan) return;
      await ask("/confirm", { ticket: plan.ticket });
      setStep("done");
    });
  const startAgain = () => {
    f.reset();
    setSent(null);
    setPlan(null);
    setError(null);
    setStep("to");
  };
  const to = f.field("to");
  const errorLine = error && (
    <p className="field-error" role="alert" style={{ marginTop: 10 }}>
      {error}
    </p>
  );

  if (step === "done" && plan)
    return (
      <Done title="Your account is deleted" again={startAgain}>
        <p>{plan.role === "owner" && plan.businesses.length ? `${plan.businesses.map((b) => b.name).join(", ")} closed on VyapaarMate, and your sign-in is gone` : "Your sign-in is gone on every device"}</p>
        <p>You can make a new account later with the same {byEmail ? "email" : "number"}</p>
      </Done>
    );

  return (
    <>
      {step === "to" ? (
        <div data-form>
          <label className="lbl" style={{ marginTop: 24 }}>
            {byEmail ? "Email on the account" : "Mobile number on the account"}
            {byEmail ? (
              <Inp {...to.props} placeholder="name@example.com" type="email" inputMode="email" autoComplete="email" required style={{ height: 48, gap: 8 }} />
            ) : (
              <Inp
                {...to.props}
                onChange={(e) => f.set("to", typedMobile(e.target.value))}
                placeholder="98765 43210"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                required
                style={{ height: 48, gap: 8 }}
                pre={<span style={{ fontWeight: 600, paddingRight: 10, borderRight: "1px solid #dfe3dc" }}>+91</span>}
              />
            )}
            <FieldError id="to" error={to.error} />
          </label>
          {routes?.phone && routes.email && (
            <button
              type="button"
              className="btn ghost sm"
              style={{ marginTop: 8 }}
              onClick={() => {
                f.reset();
                setError(null);
                setByEmail((v) => !v);
              }}
            >
              {byEmail ? "Use my mobile number" : "Use my email"}
            </button>
          )}
          {routes && !routes.phone && <p className="hint" style={{ marginTop: 8 }}>Codes go by email for now, so use the email on your account</p>}
          {errorLine}
          <button className={`btn ink lg${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: 14 }} type="button" data-submit aria-busy={busy} disabled={!routes} onClick={sendCode}>
            Send code
          </button>
        </div>
      ) : step === "code" ? (
        <div className="s-success" style={{ marginTop: 24 }}>
          <p className="lbl" id="code-label">
            Code sent to {shown}
          </p>
          <Otp key={codeKey} label="Six-digit code" error={Boolean(error)} style={{ marginTop: 8 }} onChange={() => setError(null)} onComplete={checkCode} />
          {errorLine}
          {sent?.devCode && <p className="hint" style={{ marginTop: 8 }}>Test code {sent.devCode}</p>}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <button type="button" className="btn ghost sm" onClick={startAgain}>
              {byEmail ? "Change email" : "Change number"}
            </button>
            <button type="button" className="btn ghost sm" disabled={busy} onClick={sendCode}>
              Send a new code
            </button>
          </div>
        </div>
      ) : plan ? (
        <div className="card s-success" style={{ padding: 20, marginTop: 24, borderColor: "#c21f1f" }}>
          <p className="d" style={{ fontSize: 22 }}>
            {plan.blocked ? "Not yet" : `Delete the account for ${shown}?`}
          </p>
          {plan.blocked ? (
            <p className="field-error" role="alert" style={{ fontSize: 16, marginTop: 10 }}>
              {plan.blocked}
            </p>
          ) : (
            <Consequences plan={plan} />
          )}
          {errorLine}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            {!plan.blocked && (
              <button type="button" className={`btn danger lg${busy ? " busy" : ""}`} aria-busy={busy} onClick={remove}>
                Delete my account
              </button>
            )}
            <button type="button" className="btn out lg" onClick={startAgain}>
              {plan.blocked ? "Start again later" : "Keep my account"}
            </button>
          </div>
        </div>
      ) : null}
      <Steps />
    </>
  );
}

function Steps() {
  const steps: [ReactNode, string][] = [
    [<span key="c" className="chip">First</span>, "Confirm the code we send to the number or email on your account"],
    [<span key="c" className="chip">Then</span>, "See what goes with it, and delete"],
    [<span key="c" className="chip">At once</span>, "Your sign-in is deleted on every device; a business closes with its owner"]
  ];
  return (
    <div className="card" style={{ padding: 20, marginTop: 24 }}>
      <p className="d" style={{ fontSize: 20 }}>
        How it works
      </p>
      <ol style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 10, fontSize: 15 }}>
        {steps.map(([chip, text], i) => (
          <li key={i}>
            {chip} {text}
          </li>
        ))}
      </ol>
    </div>
  );
}
