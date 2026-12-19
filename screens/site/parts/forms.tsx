"use client";

import Link from "@/ui/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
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

function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = (fn: () => void) => {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      fn();
    }, 700);
  };
  return { busy, run };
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
const STORE = "vm.deleteRequest";
const day = (at: number) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(at);

type Request = { phone: string; at: number };

const requestListeners = new Set<() => void>();
function readRequest() {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
}
function writeRequest(r: Request | null) {
  try {
    if (r) localStorage.setItem(STORE, JSON.stringify(r));
    else localStorage.removeItem(STORE);
  } catch {
    // Storage blocked: nothing is kept.
  }
  requestListeners.forEach((l) => l());
}
/** The deletion request saved in this browser, so "Track a request" still shows it on the next visit. */
function useRequest(): Request | null {
  const raw = useSyncExternalStore(
    (l) => {
      requestListeners.add(l);
      return () => requestListeners.delete(l);
    },
    readRequest,
    () => null
  );
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Request;
  } catch {
    return null;
  }
}

export function DeleteAccount() {
  const f = useFields({ phone: "" }, { phone: phoneRule });
  const [step, setStep] = useState<"phone" | "code" | "confirm">("phone");
  const [codeError, setCodeError] = useState(false);
  const request = useRequest();
  const { busy, run } = useBusy();
  const phone = f.field("phone");
  const confirm = () =>
    run(() => {
      writeRequest({ phone: pretty(f.values.phone), at: Date.now() });
    });
  const cancel = () => {
    writeRequest(null);
    setStep("phone");
    f.reset();
  };

  return (
    <>
      {request ? (
        <div className="panel s-success" style={{ padding: 20, marginTop: 24 }} role="status">
          <p className="d" style={{ fontSize: 22 }}>
            Deletion requested for {request.phone}
          </p>
          <p style={{ fontSize: 16, marginTop: 8 }}>We confirm by SMS and email when it is done. Changed your mind? Cancel before then and nothing is deleted.</p>
          <p className="hint" style={{ marginTop: 8 }}>
            Demo mode: no account was changed.
          </p>
          <button type="button" className="btn out" style={{ marginTop: 14 }} onClick={cancel}>
            Cancel the request
          </button>
        </div>
      ) : step === "phone" ? (
        <div data-form>
          <label className="lbl" style={{ marginTop: 24 }}>
            Mobile number on the account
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
          <button
            className={`btn ink lg${busy ? " busy" : ""}`}
            style={{ width: "100%", marginTop: 14 }}
            type="button"
            data-submit
            aria-busy={busy}
            onClick={() => {
              if (f.check()) run(() => setStep("code"));
            }}
          >
            Send code
          </button>
        </div>
      ) : step === "code" ? (
        <div className="s-success" style={{ marginTop: 24 }}>
          <p className="lbl" id="code-label">
            Code sent to {pretty(f.values.phone)}
          </p>
          <Otp
            label="Six-digit code"
            error={codeError}
            style={{ marginTop: 8 }}
            onChange={() => setCodeError(false)}
            onComplete={(code) => {
              if (code === "000000") setCodeError(true);
              else setStep("confirm");
            }}
          />
          {codeError ? (
            <p className="field-error" role="alert" style={{ marginTop: 8 }}>
              That code is not right. Check the SMS and try again.
            </p>
          ) : (
            <p className="hint" style={{ marginTop: 8 }}>
              Demo: any 6 digits work.
            </p>
          )}
          <button type="button" className="btn ghost sm" style={{ marginTop: 10 }} onClick={() => setStep("phone")}>
            Change number
          </button>
        </div>
      ) : (
        <div className="card s-success" style={{ padding: 20, marginTop: 24, borderColor: "#c21f1f" }}>
          <p className="d" style={{ fontSize: 22 }}>
            Delete the account for {pretty(f.values.phone)}?
          </p>
          <ul style={{ fontSize: 16, margin: "10px 0 0", paddingLeft: 20, display: "grid", gap: 4 }}>
            <li>Your profile, saved shops and consent choices are deleted</li>
            <li>Shops stop sending you updates and offers</li>
            <li>Bills for past orders stay with the shops, without your login</li>
          </ul>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            <button type="button" className={`btn danger lg${busy ? " busy" : ""}`} aria-busy={busy} onClick={confirm}>
              Delete my account
            </button>
            <button type="button" className="btn out lg" onClick={cancel}>
              Keep my account
            </button>
          </div>
        </div>
      )}
      <Track request={request} />
    </>
  );
}

function Track({ request }: { request: Request | null }) {
  const steps = request
    ? [
        [<span key="c" className="chip ok"><Icon name="check" size={14} />Done</span>, `Code confirmed, ${day(request.at)}`],
        [<span key="c" className="chip new">Now</span>, "Deleting profile and consent choices"],
        [<span key="c" className="chip">By {day(request.at + 30 * 86_400_000)}</span>, "Confirmation by SMS and email"]
      ]
    : [
        [<span key="c" className="chip">First</span>, "Confirm the code we send to your number"],
        [<span key="c" className="chip">Then</span>, "Deleting profile and consent choices"],
        [<span key="c" className="chip">Within 30 days</span>, "Confirmation by SMS and email"]
      ];
  return (
    <div className="card" style={{ padding: 20, marginTop: 24 }}>
      <p className="d" style={{ fontSize: 20 }}>
        Track a request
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
