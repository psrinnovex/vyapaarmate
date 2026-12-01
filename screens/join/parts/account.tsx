"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Act, Icon, Otp, PhoneScreen, toast } from "@/ui/vm";
import { cleanMobile } from "./checks";
import { Field, FieldError, FormProvider, TickField } from "./form";
import { BackLink, joinStore, StepBar, useJoinForm, useStepNav } from "./join";

const DEMO_PHONE_CODE = "481920";
const DEMO_EMAIL_CODE = "370415";

export const fmtMobile = (v: string) => {
  const d = cleanMobile(v);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : v;
};

/** B01: name, mobile and email, with the two required ticks. */
export function AccountStep() {
  const { form } = useJoinForm();
  const go = useStepNav();
  const submit = () => {
    if (!form.validateAll()) return;
    toast(`Codes sent to ${fmtMobile(joinStore.get().phone)} and your email`, { tone: "ok" });
    go("/join/verify");
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="join"
        pad="52px 20px 0"
        bottom={
          <div style={{ display: "grid", gap: "8px" }}>
            <button type="button" className="btn signal lg" data-submit onClick={submit}>
              Send code and continue
            </button>
            <Link className="btn ghost" href="/console/sign-in" transitionTypes={["nav-forward"]}>
              I already have an account
            </Link>
          </div>
        }
      >
        <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <img src="/brand/mark-on-light.webp" alt="" style={{ width: "32px", height: "32px" }} />
          <span className="d" style={{ fontSize: "20px", fontStretch: "110%" }}>
            VyapaarMate
          </span>
        </span>
        <p className="muted" style={{ fontSize: "14px", fontWeight: "600", marginTop: "22px" }}>
          Step 1 of 8
        </p>
        <StepBar n={1} marginTop="8px" />
        <h1 className="d" style={{ fontSize: "36px", marginTop: "18px" }}>
          Register your shop
        </h1>
        <p style={{ fontSize: "16px", marginTop: "8px" }}>About five minutes. You can save and finish later.</p>
        <div style={{ display: "grid", gap: "14px", marginTop: "20px" }}>
          <Field name="owner" label="Owner's full name" check="name" autoComplete="name" />
          <Field
            name="phone"
            label="Mobile number"
            check="mobile"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            maxLength={14}
            pre={
              <span className="muted" style={{ marginRight: "8px" }}>
                +91
              </span>
            }
            hint="You sign in with this number. We send a code to check it."
            onValue={() => joinStore.set({ phoneOk: false })}
          />
          <Field name="email" label="Email" check="email" type="email" inputMode="email" autoComplete="email" hint="For invoices and important notices." onValue={() => joinStore.set({ emailOk: false })} />
        </div>
        <div style={{ display: "grid", gap: "12px", marginTop: "18px" }}>
          <TickField name="adult" required="You must be 18 or older to register a shop.">
            I am 18 or older.
          </TickField>
          <TickField name="agree" required="Tick this to agree before you continue.">
            I agree to the{" "}
            <Link style={{ fontWeight: "600" }} href="/terms" transitionTypes={["nav-forward"]}>
              Terms
            </Link>
            , the{" "}
            <Link style={{ fontWeight: "600" }} href="/seller-agreement" transitionTypes={["nav-forward"]}>
              Seller agreement
            </Link>{" "}
            and the{" "}
            <Link style={{ fontWeight: "600" }} href="/privacy" transitionTypes={["nav-forward"]}>
              Privacy notice
            </Link>
            .
          </TickField>
        </div>
      </PhoneScreen>
    </FormProvider>
  );
}

function CodeBox({ label, sentTo, code, ok, onOk, error, setError, boxRef }: { label: string; sentTo: string; code: string; ok: boolean; onOk: () => void; error: string | null; setError: (e: string | null) => void; boxRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={boxRef}>
      <p style={{ fontWeight: "700", marginTop: "18px", display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
        <span>Code sent to {sentTo}</span>
        {ok && (
          <span className="chip ok arrive">
            <Icon name="check" size={14} />
            Verified
          </span>
        )}
      </p>
      <Otp
        key={ok ? "ok" : "open"}
        length={6}
        defaultValue={ok ? code : ""}
        height={56}
        fontSize={28}
        label={label}
        error={!!error}
        style={{ marginTop: "10px" }}
        onChange={(typed) => {
          // Checked on every change, so pasting a new code over a wrong one is checked too.
          if (typed.length < 6) return error && setError(null);
          if (typed === code) {
            setError(null);
            onOk();
          } else setError("That code is not right. Check the message and try again.");
        }}
      />
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

/** B02: both codes must match before the owner moves on. */
export function VerifyStep() {
  const data = joinStore.use();
  const go = useStepNav();
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [left, setLeft] = useState(45);
  const phoneBox = useRef<HTMLDivElement>(null);
  const emailBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);
  const submit = () => {
    const p = data.phoneOk ? null : "Type the 6-digit code we sent by SMS.";
    const e = data.emailOk ? null : "Type the 6-digit code we sent to your email.";
    setPhoneErr(p);
    setEmailErr(e);
    const first = p ? phoneBox.current : e ? emailBox.current : null;
    if (first) {
      first.querySelector<HTMLInputElement>(".otp-cell")?.focus();
      return;
    }
    go("/join/shop");
  };
  return (
    <PhoneScreen
      area="join"
      pad="48px 20px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          <button type="button" className="btn signal lg" style={{ width: "100%" }} data-submit onClick={submit}>
            Verify and continue
          </button>
        </div>
      }
    >
      <BackLink href="/join" />
      <p className="muted" style={{ fontSize: "14px", fontWeight: "600", marginTop: "2px" }}>
        Step 2 of 8
      </p>
      <StepBar n={2} />
      <h1 className="d" style={{ fontSize: "32px", marginTop: "14px" }}>
        Check your phone and email
      </h1>
      <CodeBox label="6-digit code sent by SMS" sentTo={fmtMobile(data.phone)} code={DEMO_PHONE_CODE} ok={data.phoneOk} onOk={() => joinStore.set({ phoneOk: true })} error={phoneErr} setError={setPhoneErr} boxRef={phoneBox} />
      <CodeBox label="6-digit code sent by email" sentTo={data.email} code={DEMO_EMAIL_CODE} ok={data.emailOk} onOk={() => joinStore.set({ emailOk: true })} error={emailErr} setError={setEmailErr} boxRef={emailBox} />
      <p className="muted" style={{ fontSize: "14px", marginTop: "10px" }} aria-live="polite">
        Didn&apos;t get it? Check spam, or{" "}
        {left > 0 ? (
          <>
            <span style={{ fontWeight: "600" }}>send again</span> in 0:{String(left).padStart(2, "0")}.
          </>
        ) : (
          <Act
            style={{ fontWeight: "600" }}
            onClick={() => {
              setLeft(45);
              toast("New codes sent", { tone: "ok" });
            }}
          >
            send again
          </Act>
        )}
      </p>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "18px", fontSize: "14px", lineHeight: "1.5" }}>
        You can stop any time; we save what you&apos;ve filled.
        <br />
        <span className="muted">
          Demo: the codes are {DEMO_PHONE_CODE} (SMS) and {DEMO_EMAIL_CODE} (email).
        </span>
      </div>
    </PhoneScreen>
  );
}
