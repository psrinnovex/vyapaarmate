"use client";

import Link from "@/ui/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/features/app-icon";
import { Act, Icon, Otp, PhoneScreen, toast } from "@/ui/vm";
import { cleanMobile } from "./checks";
import { Field, FieldError, FormProvider, TickField } from "./form";
import { BackLink, joinStore, StepBar, useJoinForm, useStepNav } from "./join";
import { codesByEmail, confirmCode, confirmEmailCode, requestCode, requestEmailCode, useCodeRoutes } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { LangMenu } from "@/features/i18n/picker";
import { useInvited } from "@/features/invited";
import { OpenCitiesLine } from "./soon";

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
  const [busy, setBusy] = useState(false);
  // Until WhatsApp is set up, the code goes to the email; the team checks the number when approving.
  const routes = useCodeRoutes();
  const byEmail = codesByEmail(routes);
  // The number or email our team invited is the one the code can go to.
  const invited = useInvited();
  useEffect(() => {
    if (!invited) return;
    const d = joinStore.get();
    if (invited.includes("@") ? !d.email.trim() : !d.phone.trim()) joinStore.set(invited.includes("@") ? { email: invited } : { phone: invited });
  }, [invited]);
  const submit = () => {
    if (!form.validateAll() || busy) return;
    const d = joinStore.get();
    if (syncMode() === "remote") {
      if (!routes) return;
      if (byEmail) {
        if (d.emailOk && d.emailOtp) return go("/join/verify");
        const email = d.email.trim().toLowerCase();
        setBusy(true);
        requestCode(email, "join")
          .then((sent) => {
            setBusy(false);
            joinStore.set({ emailOtp: sent, emailOk: false, phoneOk: false, phoneOtp: null });
            toast(`Code sent to ${email}`, { tone: "ok" });
            go("/join/verify");
          })
          .catch((error: Error) => {
            setBusy(false);
            toast(error.message, { tone: "bad", ms: 6000 });
          });
        return;
      }
      if (d.phoneOk && d.phoneOtp) return go("/join/verify");
      setBusy(true);
      requestCode(cleanMobile(d.phone), "join")
        .then((sent) => {
          setBusy(false);
          joinStore.set({ phoneOtp: sent, phoneOk: false, emailOk: false, emailOtp: null });
          toast(`Code sent to ${fmtMobile(d.phone)}`, { tone: "ok" });
          go("/join/verify");
        })
        .catch((error: Error) => {
          setBusy(false);
          toast(error.message, { tone: "bad", ms: 6000 });
        });
      return;
    }
    toast(`Codes sent to ${fmtMobile(d.phone)} and your email`, { tone: "ok" });
    go("/join/verify");
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="join"
        pad="52px 20px 0"
        bottom={
          <div style={{ display: "grid", gap: "8px" }}>
            <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} aria-busy={busy} data-submit onClick={submit}>
              Send code and continue
            </button>
            <Link className="btn ghost" href="/console/sign-in" transitionTypes={["nav-forward"]}>
              I already have an account
            </Link>
          </div>
        }
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <BrandMark app="business" size={32} />
          <span className="d" style={{ fontSize: "20px", fontStretch: "110%" }}>
            VyapaarMate
          </span>
          <LangMenu className="join-lang" />
        </div>
        <p className="muted" style={{ fontSize: "14px", fontWeight: "600", marginTop: "22px" }}>
          Step 1 of 8
        </p>
        <StepBar n={1} marginTop="8px" />
        <h1 className="d" style={{ fontSize: "36px", marginTop: "18px" }}>
          Register your shop
        </h1>
        <p style={{ fontSize: "16px", marginTop: "8px" }}>About five minutes. You can save and finish later.</p>
        <OpenCitiesLine />
        <div style={{ display: "grid", gap: "14px", marginTop: "20px" }}>
          <Field name="owner" placeholder="Venkata Ramana" label="Owner's full name" check="name" autoComplete="name" />
          <Field
            name="phone" placeholder="98765 43210"
            label="Mobile number"
            check="mobile"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            transform="mobile"
            pre={
              <span className="muted" style={{ marginRight: "8px" }}>
                +91
              </span>
            }
            hint={byEmail ? "The VyapaarMate team checks this number before your shop goes live." : "You sign in with this number. We send a code to check it."}
            onValue={() => joinStore.set({ phoneOk: false })}
          />
          <Field
            name="email"
            placeholder="name@example.com"
            label="Email"
            check="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            hint={byEmail ? "You sign in with this email. We send a code to check it." : "For invoices and important notices"}
            onValue={() => joinStore.set({ emailOk: false })}
          />
        </div>
        <div style={{ display: "grid", gap: "12px", marginTop: "18px" }}>
          <TickField name="adult" required="You must be 18 or older to register a shop.">
            I am 18 or older.
          </TickField>
          <TickField name="agree" required="Tick this to agree before you continue.">
            {/* Whole words around the links, so the sentence reads right in every language. */}
            I agree to:{" "}
            <Link style={{ fontWeight: "600" }} href="/terms" transitionTypes={["nav-forward"]}>
              Terms
            </Link>
            ,{" "}
            <Link style={{ fontWeight: "600" }} href="/seller-agreement" transitionTypes={["nav-forward"]}>
              Seller agreement
            </Link>
            ,{" "}
            <Link style={{ fontWeight: "600" }} href="/privacy" transitionTypes={["nav-forward"]}>
              Privacy notice
            </Link>
          </TickField>
        </div>
      </PhoneScreen>
    </FormProvider>
  );
}

function CodeBox({
  label,
  sentTo,
  code,
  ok,
  onOk,
  error,
  setError,
  boxRef,
  check,
  waiting
}: {
  label: string;
  sentTo: string;
  code: string;
  ok: boolean;
  onOk: () => void;
  error: string | null;
  setError: (e: string | null) => void;
  boxRef: React.RefObject<HTMLDivElement | null>;
  /** Real sign-in: asks the server; resolves to an error message or null. */
  check?: (typed: string) => Promise<string | null>;
  /** Shown instead of the boxes while this code can't be sent yet. */
  waiting?: string;
}) {
  const [round, setRound] = useState(0);
  if (waiting && !ok) {
    return (
      <div ref={boxRef}>
        <p style={{ fontWeight: "600", marginTop: "18px" }}>{label}</p>
        <p className="muted" style={{ fontSize: "14px", marginTop: "6px" }}>
          {waiting}
        </p>
      </div>
    );
  }
  return (
    <div ref={boxRef}>
      <p style={{ fontWeight: "600", marginTop: "18px", display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
        <span>Code sent to {sentTo}</span>
        {ok && (
          <span className="chip ok arrive">
            <Icon name="check" size={14} />
            Verified
          </span>
        )}
      </p>
      {/* Verified with a code we can't show again (a real one): the chip says it all, no empty boxes */}
      {!(ok && !code) && (
        <Otp
          key={ok ? "ok" : `open-${round}`}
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
            if (check) {
              void check(typed).then((problem) => {
                if (!problem) {
                  setError(null);
                  onOk();
                } else {
                  setError(problem);
                  setRound((r) => r + 1);
                }
              });
              return;
            }
            if (typed === code) {
              setError(null);
              onOk();
            } else setError("That code is not right. Check the message and try again.");
          }}
        />
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

/** B02: both codes must match before the owner moves on. */
export function VerifyStep() {
  const data = joinStore.use();
  const go = useStepNav();
  // Phone codes off: the email code signs the owner in, and the number waits for the team's check.
  const byEmail = codesByEmail(useCodeRoutes());
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [left, setLeft] = useState(45);
  const phoneBox = useRef<HTMLDivElement>(null);
  const emailBox = useRef<HTMLDivElement>(null);
  const remote = syncMode() === "remote";
  /** Once the last code needed is verified, the owner goes straight on to step 3. */
  const verified = (patch: { phoneOk: true } | { emailOk: true }) => {
    joinStore.set(patch);
    const d = joinStore.get();
    if ((byEmail || d.phoneOk) && d.emailOk) go("/join/shop");
  };
  const sendEmailCode = () =>
    requestEmailCode(joinStore.get().email.trim().toLowerCase())
      .then((sent) => joinStore.set({ emailOtp: sent }))
      .catch((error: Error) => setEmailErr(error.message));
  /** The phone code signs the owner in (a new account on first use), then the email code is sent. */
  const checkPhone = async (typed: string) => {
    const d = joinStore.get();
    if (!d.phoneOtp) return "Ask for a new code: go back and press Send code.";
    try {
      await confirmCode({ otpId: d.phoneOtp.otpId, phone: cleanMobile(d.phone), code: typed, purpose: "join", name: d.owner.trim() });
      void sendEmailCode();
      return null;
    } catch (error) {
      return (error as Error).message;
    }
  };
  const checkEmail = async (typed: string) => {
    const d = joinStore.get();
    if (!d.emailOtp) return "The email code is still on its way.";
    try {
      if (byEmail) await confirmCode({ otpId: d.emailOtp.otpId, email: d.email.trim().toLowerCase(), code: typed, purpose: "join", name: d.owner.trim() });
      else await confirmEmailCode(d.emailOtp.otpId, d.email.trim().toLowerCase(), typed);
      return null;
    } catch (error) {
      return (error as Error).message;
    }
  };
  const resend = async () => {
    const d = joinStore.get();
    try {
      if (byEmail) {
        if (!d.emailOk) joinStore.set({ emailOtp: await requestCode(d.email.trim().toLowerCase(), "join") });
        toast("New code sent", { tone: "ok" });
        return;
      }
      if (!d.phoneOk) joinStore.set({ phoneOtp: await requestCode(cleanMobile(d.phone), "join") });
      if (d.phoneOk && !d.emailOk) await sendEmailCode();
      toast("New code sent", { tone: "ok" });
    } catch (error) {
      toast((error as Error).message, { tone: "bad", ms: 5000 });
    }
  };
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);
  const submit = () => {
    const p = data.phoneOk || byEmail ? null : "Type the 6-digit code we sent on WhatsApp.";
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
        {byEmail ? "Check your email" : "Check your phone and email"}
      </h1>
      {byEmail && (
        <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
          The VyapaarMate team checks {fmtMobile(data.phone)} before your shop goes live.
        </p>
      )}
      {!byEmail && (
        <CodeBox
          label="6-digit code sent on WhatsApp"
          sentTo={fmtMobile(data.phone)}
          code={remote ? "" : DEMO_PHONE_CODE}
          ok={data.phoneOk}
          onOk={() => verified({ phoneOk: true })}
          error={phoneErr}
          setError={setPhoneErr}
          boxRef={phoneBox}
          check={remote ? checkPhone : undefined}
        />
      )}
      <CodeBox
        label="6-digit code sent by email"
        sentTo={data.email}
        code={remote ? "" : DEMO_EMAIL_CODE}
        ok={data.emailOk}
        onOk={() => verified({ emailOk: true })}
        error={emailErr}
        setError={setEmailErr}
        boxRef={emailBox}
        check={remote ? checkEmail : undefined}
        waiting={remote && !data.emailOtp && !byEmail ? (data.phoneOk ? `Sending a code to ${data.email}…` : "We email you a code once your phone number is checked.") : undefined}
      />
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
              if (remote) return void resend();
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
          {remote ? (
            <>
              {data.phoneOtp?.devCode && !data.phoneOk && (
                <>
                  Testing: WhatsApp code <b className="num" style={{ color: "#000", fontSize: "16px" }}>{data.phoneOtp.devCode}</b>.{" "}
                </>
              )}
              {data.emailOtp?.devCode && !data.emailOk && (
                <>
                  Email code <b className="num" style={{ color: "#000", fontSize: "16px" }}>{data.emailOtp.devCode}</b>.
                </>
              )}
            </>
          ) : (
            <>
              Demo: the codes are <b className="num" style={{ color: "#000", fontSize: "16px" }}>{DEMO_PHONE_CODE}</b> (WhatsApp) and{" "}
              <b className="num" style={{ color: "#000", fontSize: "16px" }}>{DEMO_EMAIL_CODE}</b> (email).
            </>
          )}
        </span>
      </div>
    </PhoneScreen>
  );
}
