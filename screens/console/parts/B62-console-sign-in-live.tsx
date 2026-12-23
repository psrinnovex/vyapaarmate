"use client";

import Link, { useRouter } from "@/ui/link";
import { Fragment, useEffect, useState } from "react";
import { Act, Icon, Inp, Otp, Seg, Tick, toast } from "@/ui/vm";
import { inr } from "@/features/sync/format";
import { cleanPhone, phonePattern } from "@/features/sync/model";
import { codesByEmail, confirmCode, passwordSignIn, requestCode, requestReset, useCodeRoutes } from "@/features/sync/account";
import { SyncProvider } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { typedMobile } from "@/screens/join/parts/checks";
import { Count, Wash, firstName, paidToday, useShopData } from "./shop-ops";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const segStyle = {
  style: { display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "24px", fontSize: "15px" },
  onStyle: { flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", background: "#fff" },
  offStyle: { flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }
} as const;

export function SignInForm() {
  const router = useRouter();
  const [mode, setMode] = useState(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [own, setOwn] = useState(false);
  const [mobile, setMobile] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState<{ otpId: string; devCode?: string } | null>(null);
  const [failure, setFailure] = useState("");
  // Someone on the team with no mobile number gets the code by email instead.
  const [viaEmail, setViaEmail] = useState(false);
  const remote = syncMode() === "remote";
  // Until WhatsApp is set up, the sign-in code goes to the email on the account.
  const routes = useCodeRoutes();
  const emailCodes = !remote || !!routes?.email;
  const byEmail = codesByEmail(routes) || (viaEmail && emailCodes);
  const canSwitch = !codesByEmail(routes) && !!routes?.phone && emailCodes;
  const pickEmail = (on: boolean) => {
    setViaEmail(on);
    setCodeSent(false);
    setOtp(null);
    setTried(false);
    setFailure("");
  };
  // A team invite by email links here with the address after #, so it never reaches a server log.
  useEffect(() => {
    const invited = new URLSearchParams(window.location.hash.slice(1)).get("email");
    if (!invited) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the link on arrival
    setEmail(invited);
    setMode(0);
    setViaEmail(true);
  }, []);
  const failed = (error: Error) => {
    setBusy(false);
    setFailure(error.message);
    toast(error.message, { tone: "bad", ms: 5000 });
  };

  const emailErr = !emailPattern.test(email.trim()) ? "Enter the email you registered with, like name@gmail.com." : "";
  const passErr = password.length < 8 ? "Your password has at least 8 characters." : "";
  const phoneErr = !phonePattern.test(cleanPhone(mobile)) ? "Enter your 10-digit mobile number." : "";

  const done = (code = "") => {
    setBusy(true);
    if (remote) {
      if (!otp) return failed(new Error("Ask for a code first."));
      confirmCode(byEmail ? { otpId: otp.otpId, email: email.trim().toLowerCase(), code, purpose: "business" } : { otpId: otp.otpId, phone: cleanPhone(mobile), code, purpose: "business" })
        .then(({ account }) => {
          toast(`Signed in as ${account.name || "the owner"}`, { tone: "ok" });
          router.push("/console", { transitionTypes: ["nav-forward"] });
        })
        .catch(failed);
      return;
    }
    window.setTimeout(() => {
      toast(`Signed in as Venkata Ramana${own ? ". This computer stays signed in." : ""}`, { tone: "ok" });
      router.push("/console", { transitionTypes: ["nav-forward"] });
    }, 450);
  };

  const submitEmail = () => {
    setTried(true);
    if (emailErr) return document.getElementById("signin-email")?.focus();
    if (passErr) return document.getElementById("signin-password")?.focus();
    if (remote) {
      setBusy(true);
      passwordSignIn(email.trim().toLowerCase(), password, "business")
        .then(({ account }) => {
          toast(`Signed in as ${account.name || "the owner"}`, { tone: "ok" });
          router.push("/console", { transitionTypes: ["nav-forward"] });
        })
        .catch(failed);
      return;
    }
    done();
  };
  const sendCode = () => {
    if (remote && !routes) return;
    setTried(true);
    if (byEmail ? emailErr : phoneErr) return document.getElementById(byEmail ? "signin-code-email" : "signin-phone")?.focus();
    if (remote) {
      setFailure("");
      const to = byEmail ? email.trim().toLowerCase() : cleanPhone(mobile);
      requestCode(to, "business")
        .then((sent) => {
          setOtp(sent);
          setCodeSent(true);
          setTried(false);
          toast(`Code sent to ${byEmail ? to : `+91 ${to}`}`, { tone: "ok" });
        })
        .catch(failed);
      return;
    }
    setCodeSent(true);
    setTried(false);
    toast(byEmail ? `Code sent to ${email.trim()}` : `Code sent to +91 ${cleanPhone(mobile)} on WhatsApp`, { tone: "ok" });
  };

  const error = (id: string, text: string) =>
    tried && text ? (
      <p className="field-error" role="alert" id={id}>
        {text}
      </p>
    ) : null;

  return (
    <div data-form="">
      <Seg
        index={mode}
        onChange={(i) => {
          setMode(i);
          setTried(false);
        }}
        label="Sign in with"
        {...segStyle}
        items={[<Fragment key={0}>{byEmail ? "Email code" : "Phone code"}</Fragment>, <Fragment key={1}>{byEmail ? "Password" : "Email"}</Fragment>]}
      />
      {mode === 1 ? (
        <>
          <label className="lbl" style={{ marginTop: "18px" }}>
            Email
            <Inp
              id="signin-email"
              placeholder="name@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => email && setTried(true)}
              type="email"
              inputMode="email"
              autoComplete="email"
              invalid={tried && !!emailErr}
              aria-describedby={tried && emailErr ? "email-err" : undefined}
              style={{ height: "48px", gap: "8px" }}
            />
            {error("email-err", emailErr)}
          </label>
          <label className="lbl" style={{ marginTop: "14px" }}>
            Password
            <Inp
              id="signin-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              invalid={tried && !!passErr}
              aria-describedby={tried && passErr ? "pass-err" : undefined}
              style={{ height: "48px", gap: "8px" }}
              post={
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} style={{ display: "flex", border: 0, background: "transparent", padding: 6, margin: -6, color: show ? "#06702a" : "inherit" }}>
                  <Icon name="eye" size={20} />
                </button>
              }
            />
            {error("pass-err", passErr)}
          </label>
          <p style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: "12px", fontSize: "15px" }}>
            <Tick on={own} onChange={setOwn} style={{ margin: "0" }}>
              This is my own computer
            </Tick>
            <Act
              style={{ fontWeight: "600" }}
              onClick={() => {
                if (emailErr) {
                  setTried(true);
                  document.getElementById("signin-email")?.focus();
                  return;
                }
                if (remote) void requestReset(email.trim().toLowerCase()).catch(() => undefined);
                toast(remote ? `If ${email.trim()} has an account, a reset link is on its way. It works for 30 minutes.` : `We sent a reset link to ${email.trim()}. Demo: no email is sent.`, { tone: "info", ms: 5000 });
              }}
            >
              Forgot password?
            </Act>
          </p>
          <button type="button" data-submit="" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: "20px" }} onClick={submitEmail} aria-busy={busy}>
            Sign in
          </button>
          {failure && (
            <p className="field-error" role="alert" style={{ marginTop: 8 }}>
              {failure}
            </p>
          )}
          {!remote && (
            <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
              Demo: any password of 8 or more characters works.
            </p>
          )}
        </>
      ) : (
        <>
          {byEmail ? (
            <label className="lbl" style={{ marginTop: "18px" }}>
              Email on your account
              <Inp
                id="signin-code-email"
                placeholder="name@gmail.com"
                value={email}
                onChange={(e) => (setEmail(e.target.value), codeSent && setCodeSent(false))}
                type="email"
                inputMode="email"
                autoComplete="email"
                invalid={tried && !!emailErr}
                aria-describedby={tried && emailErr ? "code-email-err" : undefined}
                style={{ height: "48px", gap: "8px" }}
              />
              {error("code-email-err", emailErr)}
            </label>
          ) : (
            <label className="lbl" style={{ marginTop: "18px" }}>
              Mobile number
              <Inp
                id="signin-phone"
                value={mobile}
                onChange={(e) => setMobile(typedMobile(e.target.value))}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="98765 43210"
                invalid={tried && !!phoneErr}
                aria-describedby={tried && phoneErr ? "phone-err" : undefined}
                style={{ height: "48px", gap: "8px" }}
                pre={<span className="muted">+91</span>}
              />
              {error("phone-err", phoneErr)}
            </label>
          )}
          {canSwitch && (
            <Act onClick={() => pickEmail(!viaEmail)} style={{ fontWeight: 600, fontSize: 15, marginTop: 12, display: "inline-block" }}>
              {viaEmail ? "Use my mobile number instead" : "No mobile number? Get the code by email"}
            </Act>
          )}
          {!codeSent ? (
            <button type="button" data-submit="" className="btn signal lg" style={{ width: "100%", marginTop: "20px" }} onClick={sendCode}>
              Send code
            </button>
          ) : (
            <>
              <p style={{ fontWeight: 600, fontSize: 15, marginTop: 16 }}>{byEmail ? "Code from the email" : "Code from WhatsApp"}</p>
              <Otp length={6} height={52} fontSize={24} style={{ marginTop: 8 }} error={!!failure} onChange={() => failure && setFailure("")} onComplete={(code) => done(code)} />
              {failure && (
                <p className="field-error" role="alert" style={{ marginTop: 8 }}>
                  {failure}
                </p>
              )}
              <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                {remote ? (otp?.devCode ? `Testing: your code is ${otp.devCode}. ` : "") : "Demo: any 6 digits work. "}
                <Act onClick={() => (remote ? sendCode() : toast("A new code is on its way", { tone: "info" }))} style={{ fontWeight: 600 }}>
                  Send again
                </Act>
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Who signs in here. In the demo cashiers use a staff PIN on the counter screen; a real shop has
 * no PINs yet, so each person on the team signs in with their own account.
 */
export function WhoSignsIn() {
  if (syncMode() === "remote") {
    return (
      <p className="muted" style={{ fontSize: "16px", marginTop: "12px" }}>
        For the owner and the team on a computer, each person signs in with their own account
      </p>
    );
  }
  return (
    <>
      <p className="muted" style={{ fontSize: "16px", marginTop: "12px" }}>
        For owners and managers on a computer. Cashiers and receptionists use a staff PIN on the shop&apos;s counter screen.
      </p>
      <Link href="/console/pin" transitionTypes={["nav-forward"]} style={{ display: "inline-block", fontSize: "15px", fontWeight: 600, marginTop: "6px" }}>
        Open the counter screen
      </Link>
    </>
  );
}

/** A live preview of a demo shop beside the form; it never shows a real business's data. */
export function SignInLivePanel() {
  return (
    <SyncProvider device="lab-counter">
      <LivePanel />
    </SyncProvider>
  );
}

function LivePanel() {
  const data = useShopData();
  const latest = [...data.todays].filter((o) => o.status !== "CANCELLED").sort((a, b) => b.createdAt - a.createdAt)[0];
  const total = paidToday(data.payments, data.today).reduce((s, p) => s + p.amount, 0);
  return (
    <>
      <p style={{ display: "flex", gap: "10px", alignItems: "center", color: "#a6ada3" }}>
        {syncMode() === "remote" ? (
          <span>A sample shop, to show how your counter looks</span>
        ) : (
          <>
            <span className="live"></span>
            <span>
              <span translate="no">{data.shop?.name ?? "Sri Sai Tiffins"}</span>, live right now
            </span>
          </>
        )}
      </p>
      <div style={{ background: "#fff", color: "#000", borderRadius: "16px", padding: "16px", maxWidth: "420px", minHeight: 122 }} aria-live="polite">
        {latest ? (
          <Wash value={latest.id} style={{ display: "block", borderRadius: 8 }}>
            <p style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="num" style={{ fontSize: "30px" }}>
                #{latest.token}
              </span>
              <span className={`chip ${latest.status === "NEW" ? "new" : "ok"}`}>{latest.status === "NEW" ? "New" : "Accepted"}</span>
            </p>
            <p>
              {firstName(latest.customer)}, {latest.lines.map((l, i) => `${i ? l.name.toLowerCase() : l.name}${l.qty > 1 ? ` ×${l.qty}` : ""}`).join(", ")}
            </p>
            <p className="num" style={{ fontSize: "22px", marginTop: "6px" }}>
              {inr(latest.total)}
            </p>
          </Wash>
        ) : (
          <p className="muted">Waiting for the first order…</p>
        )}
      </div>
      <div className="raised" style={{ padding: "14px 16px", maxWidth: "420px", display: "flex", gap: "10px", alignItems: "center" }}>
        <span className="live"></span>
        <Count value={data.ready ? total : undefined} format={inr} className="num" style={{ fontSize: "26px" }} />
        <span style={{ color: "#a6ada3" }}>in today</span>
      </div>
    </>
  );
}
