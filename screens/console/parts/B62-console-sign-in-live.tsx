"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { Act, Icon, Inp, Otp, Seg, Tick, toast } from "@/ui/vm";
import { inr } from "@/features/sync/format";
import { cleanPhone, phonePattern } from "@/features/sync/model";
import { Count, OwnerSync, Wash, firstName, paidToday, useShopData } from "./shop-ops";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const segStyle = {
  style: { display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "24px", fontSize: "15px" },
  onStyle: { flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "700", background: "#fff" },
  offStyle: { flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }
} as const;

export function SignInForm() {
  const router = useRouter();
  const [mode, setMode] = useState(1);
  const [email, setEmail] = useState("venkata.sritiffins@gmail.com");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [own, setOwn] = useState(false);
  const [mobile, setMobile] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const emailErr = !emailPattern.test(email.trim()) ? "Enter the email you registered with, like name@gmail.com." : "";
  const passErr = password.length < 8 ? "Your password has at least 8 characters." : "";
  const phoneErr = !phonePattern.test(cleanPhone(mobile)) ? "Enter your 10-digit mobile number." : "";

  const done = () => {
    setBusy(true);
    window.setTimeout(() => {
      toast(`Signed in as Venkata Ramana${own ? ". This computer stays signed in." : ""}`, { tone: "ok" });
      router.push("/console", { transitionTypes: ["nav-forward"] });
    }, 450);
  };

  const submitEmail = () => {
    setTried(true);
    if (emailErr) return document.getElementById("signin-email")?.focus();
    if (passErr) return document.getElementById("signin-password")?.focus();
    done();
  };
  const sendCode = () => {
    setTried(true);
    if (phoneErr) return document.getElementById("signin-phone")?.focus();
    setCodeSent(true);
    setTried(false);
    toast(`Code sent to +91 ${cleanPhone(mobile)} by SMS`, { tone: "ok" });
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
        items={[<Fragment key={0}>Phone code</Fragment>, <Fragment key={1}>Email</Fragment>]}
      />
      {mode === 1 ? (
        <>
          <label className="lbl" style={{ marginTop: "18px" }}>
            Email
            <Inp
              id="signin-email"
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
              style={{ fontWeight: "700" }}
              onClick={() => {
                if (emailErr) {
                  setTried(true);
                  document.getElementById("signin-email")?.focus();
                  return;
                }
                toast(`We sent a reset link to ${email.trim()}. Demo: no email is sent.`, { tone: "info", ms: 5000 });
              }}
            >
              Forgot password?
            </Act>
          </p>
          <button type="button" data-submit="" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: "20px" }} onClick={submitEmail} aria-busy={busy}>
            Sign in
          </button>
          <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
            Demo: any password of 8 or more characters works.
          </p>
        </>
      ) : (
        <>
          <label className="lbl" style={{ marginTop: "18px" }}>
            Mobile number
            <Inp
              id="signin-phone"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/[^\d\s+]/g, ""))}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="98765 43210"
              maxLength={14}
              invalid={tried && !!phoneErr}
              aria-describedby={tried && phoneErr ? "phone-err" : undefined}
              style={{ height: "48px", gap: "8px" }}
              pre={<span className="muted">+91</span>}
            />
            {error("phone-err", phoneErr)}
          </label>
          {!codeSent ? (
            <button type="button" data-submit="" className="btn signal lg" style={{ width: "100%", marginTop: "20px" }} onClick={sendCode}>
              Send code
            </button>
          ) : (
            <>
              <p style={{ fontWeight: 600, fontSize: 15, marginTop: 16 }}>Code from the SMS</p>
              <Otp length={6} height={52} fontSize={24} style={{ marginTop: 8 }} onComplete={() => done()} />
              <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                Demo: any 6 digits work.{" "}
                <Act onClick={() => toast("A new code is on its way.", { tone: "info" })} style={{ fontWeight: 600 }}>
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

export function SignInLivePanel() {
  return (
    <OwnerSync>
      <LivePanel />
    </OwnerSync>
  );
}

function LivePanel() {
  const data = useShopData();
  const latest = [...data.todays].filter((o) => o.status !== "CANCELLED").sort((a, b) => b.createdAt - a.createdAt)[0];
  const total = paidToday(data.payments, data.today).reduce((s, p) => s + p.amount, 0);
  return (
    <>
      <p style={{ display: "flex", gap: "10px", alignItems: "center", color: "#a6ada3" }}>
        <span className="live"></span>Live at {data.shop?.name ?? "Sri Sai Tiffins"} right now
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
