"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cityWords, openInPin } from "@/features/cities";
import { currentLang } from "@/features/i18n/engine";
import { PRE_FIELDS, PRE_SHOP_KINDS, preProblem, type PreField, type PreKind, type PreRegistration } from "@/features/launch";
import { usePlatform } from "@/features/platform-live";
import { takeForPreRegister } from "@/features/pre-fill";
import { waShare } from "@/features/whatsapp";
import { absoluteUrl } from "@/lib/site";
import { typedMobile } from "@/screens/join/parts/checks";
import Link from "@/ui/link";
import { Icon, Inp, Tick, type IconName } from "@/ui/vm";

const CHOICES: { kind: PreKind; icon: IconName; name: string; note: string }[] = [
  { kind: "shop", icon: "store", name: "I have a business", note: "Take orders, bookings and UPI payments" },
  { kind: "customer", icon: "user", name: "I'm a customer", note: "Order and book from shops near me" }
];

const NEXT: Record<PreKind, string[]> = {
  shop: ["We message you when VyapaarMate opens in your area", "You register your shop in about five minutes", "Our team checks your details and sets up your menu with you"],
  customer: ["We message you when VyapaarMate opens in your area", "You find shops near you, in the browser or the app", "You order or book, and pay the shop by UPI or at the counter"]
};

const EMPTY: PreRegistration = { kind: "shop", name: "", phone: "", email: "", shopName: "", shopKind: "", town: "", pin: "" };

const nothing = () => () => undefined;
/** ?for= picks the choice and ?from= says where they came from; empty while the server draws the page. */
const useQuery = () => new URLSearchParams(useSyncExternalStore(nothing, () => window.location.search, () => ""));

/** The pre-registration form (POST /api/v2/intake/pre-register), and what happens next. */
export function PreRegister() {
  const query = useQuery();
  const [picked, setPicked] = useState<PreKind | null>(null);
  const kind = picked ?? (query.get("for") === "customer" ? "customer" : "shop");
  const [values, setValues] = useState(EMPTY);
  const [left, setLeft] = useState<Partial<Record<PreField, boolean>>>({});
  const [agree, setAgree] = useState(false);
  const [agreeError, setAgreeError] = useState(false);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ ref: string; form: PreRegistration } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  // What they typed before coming here from the shop finder or the shop registration.
  useEffect(() => {
    const known = takeForPreRegister();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once on arrival
    setValues((now) => ({ ...now, ...known, kind: now.kind }));
  }, []);
  const { launch, served } = usePlatform();
  /** Nothing to wait for: VyapaarMate is open where this PIN code is. */
  const openThere = launch.open && /^\d{6}$/.test(values.pin) && openInPin(served, values.pin);

  const all: PreRegistration = { ...values, kind };
  const set = (field: PreField, value: string) => setValues((now) => ({ ...now, [field]: value }));
  const errorOf = (field: PreField) => (left[field] ? preProblem(field, all) : null);
  const focus = (field: string) => form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setLeft(Object.fromEntries(PRE_FIELDS.map((field) => [field, true])));
    setAgreeError(!agree);
    // In the order they stand on the page, so the first wrong one gets the cursor.
    const wrong = (["shopName", "shopKind", "name", "phone", "town", "pin", "email"] as const).find((field) => preProblem(field, all));
    if (wrong || !agree) return focus(wrong ?? "agree");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/intake/pre-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...all, agree: true, lang: currentLang(), from: query.get("from"), website: trap })
      });
      const data = (await res.json().catch(() => ({}))) as { ref?: string; error?: string };
      if (!res.ok || !data.ref) setError(data.error ?? "That didn't send. Try again in a moment");
      else setDone({ ref: data.ref, form: all });
    } catch {
      setError("That didn't send. Check your internet and try again");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Done
        reference={done.ref}
        form={done.form}
        again={() => {
          setDone(null);
          setValues(EMPTY);
          setLeft({});
          setAgree(false);
        }}
      />
    );
  }

  const text = (field: PreField, label: React.ReactNode, props: React.ComponentProps<typeof Inp> = {}) => (
    <label className="lbl">
      {label}
      <Inp
        name={field}
        value={values[field]}
        onChange={(e: { target: { value: string } }) => set(field, e.target.value)}
        onBlur={() => values[field] && setLeft((now) => ({ ...now, [field]: true }))}
        invalid={!!errorOf(field)}
        aria-describedby={errorOf(field) ? `pre-${field}-error` : undefined}
        {...props}
      />
      <Problem field={field} error={errorOf(field)} />
    </label>
  );

  return (
    <div className="s-pre-cols">
      <form ref={form} className="s-pre-form" onSubmit={(e) => void submit(e)} noValidate>
        <fieldset className="s-pre-who">
          <legend className="sr-only">Who is pre-registering</legend>
          {CHOICES.map((choice) => (
            <label key={choice.kind} className="s-pre-choice" data-on={kind === choice.kind || undefined}>
              <input type="radio" name="kind" className="sr-only" checked={kind === choice.kind} onChange={() => setPicked(choice.kind)} />
              <Icon name={choice.icon} size={24} />
              <span>
                <b>{choice.name}</b>
                <span className="muted">{choice.note}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {kind === "shop" && (
          <>
            {text("shopName", "Business name", { autoComplete: "organization", maxLength: 80 })}
            <fieldset className="s-pre-kinds">
              <legend>Kind of business</legend>
              <div>
                {PRE_SHOP_KINDS.map((name) => (
                  <label key={name} className="chip" data-on={values.shopKind === name || undefined}>
                    <input type="radio" name="shopKind" className="sr-only" checked={values.shopKind === name} onChange={() => set("shopKind", name)} />
                    {name}
                  </label>
                ))}
              </div>
              <Problem field="shopKind" error={errorOf("shopKind")} />
            </fieldset>
          </>
        )}
        <div className="s-grid2">
          {text("name", "Your name", { autoComplete: "name", maxLength: 80 })}
          {text("phone", "Mobile number", {
            type: "tel",
            inputMode: "tel",
            autoComplete: "tel-national",
            placeholder: "98765 43210",
            onChange: (e: { target: { value: string } }) => set("phone", typedMobile(e.target.value)),
            pre: <span className="s-pre-91">+91</span>
          })}
        </div>
        <div className="s-grid2">
          {text("town", "Area and town", { placeholder: "Jayanagar, Bengaluru", autoComplete: "address-level2", maxLength: 80 })}
          {text("pin", "PIN code", { inputMode: "numeric", autoComplete: "postal-code", placeholder: "560041", maxLength: 6, onChange: (e: { target: { value: string } }) => set("pin", e.target.value.replace(/\D/g, "").slice(0, 6)) })}
        </div>
        {openThere && <OpenThere kind={kind} />}
        {text("email", <span>Email <span className="muted" style={{ fontWeight: 400 }}>if you have one</span></span>, { type: "email", inputMode: "email", autoComplete: "email", maxLength: 120 })}

        {/* People never see or reach this; form robots fill it in. */}
        <label className="s-pre-trap" aria-hidden>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </label>

        <div>
          <Tick
            name="agree"
            on={agree}
            onChange={(on) => {
              setAgree(on);
              if (on) setAgreeError(false);
            }}
          >
            <span style={{ fontSize: 15, fontWeight: 400 }}>
              I am 18 or older. VyapaarMate may call or message me about its opening, by SMS, WhatsApp or email. I have read the <Link href="/terms">Terms</Link> and the <Link href="/privacy">Privacy notice</Link>.
            </span>
          </Tick>
          {agreeError && (
            <p className="field-error" role="alert" style={{ marginTop: 6 }}>
              Tick the box so we may contact you
            </p>
          )}
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn signal lg" aria-disabled={busy} style={{ width: "100%" }}>
          {busy ? "Sending" : "Pre-register"}
        </button>
        <p className="muted" style={{ fontSize: 14 }}>
          Free. It is not an account or a contract, and you can{" "}
          <Link href="/contact">ask us to take your name off</Link>{" "}
          at any time.
        </p>
      </form>
      <Next kind={kind} />
    </div>
  );
}

/** Under the PIN code when we are open there already. */
function OpenThere({ kind }: { kind: PreKind }) {
  return (
    <div className="panel" role="status" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "14px 16px" }}>
      <p style={{ flex: "1 1 220px", fontSize: 15 }}>We are open at this PIN code already</p>
      <Link className="btn out sm" href={kind === "shop" ? "/join" : "/shops"}>
        {kind === "shop" ? "Register your shop" : "Find a shop"}
      </Link>
    </div>
  );
}

function Problem({ field, error }: { field: string; error: string | null }) {
  if (!error) return null;
  return (
    <span className="field-error" role="alert" id={`pre-${field}-error`}>
      {error}
    </span>
  );
}

function Next({ kind }: { kind: PreKind }) {
  return (
    <aside className="s-pre-next">
      <h2 className="d">What happens next</h2>
      <ol>
        {NEXT[kind].map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {kind === "shop" && (
        <p>
          0% commission, no setup fee and a free plan.{" "}
          <Link href="/pricing" style={{ fontWeight: 600 }}>
            See the prices
          </Link>
        </p>
      )}
    </aside>
  );
}

function Done({ reference, form, again }: { reference: string; form: PreRegistration; again: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "center" });
  }, []);
  const { launch, served } = usePlatform();
  const share = `VyapaarMate is ${launch.open ? "open" : "opening soon"} in ${cityWords(served)}${served.everywhere ? "" : " and comes to more cities one by one"}. Shops and customers can pre-register free: ${absoluteUrl("/pre-register?from=share")}`;
  return (
    <div className="s-pre-cols s-success">
      <div className="s-pre-form" role="status">
        <h2 ref={heading} tabIndex={-1} className="d" style={{ fontSize: 32, display: "flex", gap: 12, alignItems: "center", outline: "none" }}>
          <Icon name="check" size={28} style={{ color: "#06702a", flexShrink: 0 }} />
          {form.kind === "shop" ? "Your shop is on the list" : "You are on the list"}
        </h2>
        <p style={{ fontSize: 18 }}>
          We message <span className="num" translate="no">+91 {typedMobile(form.phone)}</span> when VyapaarMate opens in {form.town.trim()}.
        </p>
        <p style={{ fontSize: 16 }}>
          Reference{" "}
          <b className="num" translate="no">
            {reference}
          </b>
          . Something wrong? Send the form again with the same number and we correct it.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <a className="btn signal" href={waShare(share)} target="_blank" rel="noopener noreferrer">
            Share on WhatsApp
          </a>
          <button type="button" className="btn out" onClick={again}>
            Pre-register someone else
          </button>
        </div>
      </div>
      <Next kind={form.kind} />
    </div>
  );
}
