"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, Inp, Otp, Tick, toast } from "@/ui/vm";
import { passwordSignIn, requestReset, twoStep } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { ME_EMAIL } from "./data";
import { audit, update, useAdmin } from "./store";

const WORK = /^[a-z0-9._%+-]+@pshrinnovex\.in$/i;

/** A01: work email and password, then the two-step code. */
export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState(ME_EMAIL);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  const check = (field: "email" | "password", value: string) => {
    if (field === "email") return !value.trim() ? "Enter your work email." : WORK.test(value.trim()) ? undefined : "Use your @pshrinnovex.in work email.";
    return !value ? "Enter your password." : value.length < 8 ? "Team passwords have at least 8 characters. Check it and try again." : undefined;
  };

  const submit = () => {
    const next = { email: check("email", email), password: check("password", password) };
    setErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passRef.current?.focus();
    setBusy(true);
    update((s) => ({ ...s, session: { ...s.session, email: email.trim().toLowerCase() } }));
    if (syncMode() === "remote") {
      const back = new URLSearchParams(window.location.search).get("next");
      passwordSignIn(email.trim().toLowerCase(), password, "admin")
        .then(() => router.push(`/admin/sign-in/code${back ? `?next=${encodeURIComponent(back)}` : ""}`, { transitionTypes: ["nav-forward"] }))
        .catch((error: Error) => {
          setBusy(false);
          setErrors({ password: error.message });
          passRef.current?.focus();
        });
      return;
    }
    window.setTimeout(() => router.push("/admin/sign-in/code", { transitionTypes: ["nav-forward"] }), 450);
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="lbl" style={{ marginTop: "20px" }}>
        Work email
        <Inp
          ref={emailRef as React.Ref<HTMLInputElement>}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors({ ...errors, email: undefined });
          }}
          onBlur={() => setErrors((x) => ({ ...x, email: check("email", email) }))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !check("email", email)) {
              e.preventDefault();
              passRef.current?.focus();
            }
          }}
          invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          type="email"
          inputMode="email"
          autoComplete="email"
          enterKeyHint="next"
          style={{ height: "48px", gap: "8px" }}
        />
        {errors.email && (
          <p id="email-error" className="field-error" role="alert">
            {errors.email}
          </p>
        )}
      </label>
      <label className="lbl" style={{ marginTop: "14px" }}>
        Password
        <Inp
          ref={passRef as React.Ref<HTMLInputElement>}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors({ ...errors, password: undefined });
          }}
          onBlur={() => password && setErrors((x) => ({ ...x, password: check("password", password) }))}
          invalid={!!errors.password}
          aria-describedby={errors.password ? "password-error" : undefined}
          placeholder="••••••••"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          enterKeyHint="go"
          style={{ height: "48px", gap: "8px" }}
          post={
            <button type="button" className="adm-pw" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow((v) => !v)}>
              <Icon name="eye" size={20} />
            </button>
          }
        />
        {errors.password && (
          <p id="password-error" className="field-error" role="alert">
            {errors.password}
          </p>
        )}
      </label>
      <button className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: "20px" }} type="submit" aria-busy={busy}>
        Continue
      </button>
    </form>
  );
}

/** A01b: the authenticator code. Any 6 digits work in the demo. */
export function TwoStepForm() {
  const router = useRouter();
  const admin = useAdmin();
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>(".otp-cell")?.focus();
  }, []);

  const submit = (value = code) => {
    if (busy) return;
    if (value.length < 6) {
      setError("Enter all 6 digits from your authenticator app.");
      box.current?.querySelector<HTMLInputElement>(".otp-cell:not(.filled)")?.focus();
      return;
    }
    setError("");
    setBusy(true);
    if (syncMode() === "remote") {
      const back = new URLSearchParams(window.location.search).get("next");
      twoStep(value)
        .then(() => {
          update((s) => ({ ...s, session: { ...s.session, trusted: trust, signedInAt: Date.now() } }));
          audit("Signed in", "Two-step: authenticator", "sign-in");
          toast("Signed in. Two-step is on.", { tone: "ok" });
          router.push(back?.startsWith("/admin") ? back : "/admin", { transitionTypes: ["nav-forward"] });
        })
        .catch((error: Error) => {
          setBusy(false);
          setError(error.message);
          box.current?.querySelector<HTMLInputElement>(".otp-cell")?.focus();
        });
      return;
    }
    update((s) => ({ ...s, session: { ...s.session, trusted: trust, signedInAt: Date.now() } }));
    audit("Signed in", "Two-step: authenticator", "sign-in");
    window.setTimeout(() => {
      toast(trust ? "Signed in. This computer is trusted for 12 hours." : "Signed in. Two-step is on.", { tone: "ok" });
      router.push("/admin", { transitionTypes: ["nav-forward"] });
    }, 450);
  };

  return (
    <>
      <p className="muted" style={{ fontSize: "15px", marginTop: "8px" }}>
        From the authenticator app on your phone, for {admin.base ? admin.session.email : ME_EMAIL}.
      </p>
      <div ref={box}>
        <Otp
          length={6}
          height={56}
          fontSize={28}
          label="6-digit code"
          style={{ marginTop: "20px" }}
          error={!!error}
          onChange={(v) => {
            setCode(v);
            if (error) setError("");
          }}
          onComplete={(v) => submit(v)}
        />
      </div>
      {error && (
        <p className="field-error" role="alert" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
      <Tick style={{ marginTop: "16px" }} on={trust} onChange={setTrust}>
        <span>Trust this computer for 12 hours</span>
      </Tick>
      <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: "20px" }} onClick={() => submit()} aria-busy={busy}>
        Sign in
      </button>
    </>
  );
}

/** A23: reset link and recovery codes. */
export function LostAccess() {
  const router = useRouter();
  const admin = useAdmin();
  const [sentAt, setSentAt] = useState(0);
  const [wait, setWait] = useState(0);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!sentAt) return;
    const tick = () => setWait(Math.max(0, 30 - Math.round((Date.now() - sentAt) / 1000)));
    const t = window.setInterval(tick, 1000);
    const first = window.setTimeout(tick, 0);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(first);
    };
  }, [sentAt]);

  const email = admin.base ? admin.session.email : ME_EMAIL;
  const use = () => {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(clean)) {
      setError("Recovery codes look like 7KQ2-M9XD: 8 letters or numbers.");
      field.current?.focus();
      return;
    }
    if (syncMode() === "remote") {
      twoStep(clean, true)
        .then((data) => {
          const left = data.recoveryCodesLeft ?? 0;
          update((s) => ({ ...s, session: { ...s.session, recoveryLeft: left, signedInAt: Date.now() } }));
          audit("Signed in", `Recovery code, ${left} left`, "sign-in");
          toast(`Signed in with a recovery code. ${left} left; make new ones in Settings soon.`, { tone: "ok", ms: 4200 });
          router.push("/admin", { transitionTypes: ["nav-forward"] });
        })
        .catch((error: Error) => {
          setError(error.message);
          field.current?.focus();
        });
      return;
    }
    const leftOver = Math.max(0, admin.session.recoveryLeft - 1);
    update((s) => ({ ...s, session: { ...s.session, recoveryLeft: leftOver, signedInAt: Date.now() } }));
    audit("Signed in", `Recovery code, ${leftOver} left`, "sign-in");
    toast(`Signed in with a recovery code. ${leftOver} left; make new ones in Settings soon.`, { tone: "ok", ms: 4200 });
    router.push("/admin", { transitionTypes: ["nav-forward"] });
  };

  return (
    <>
      <button
        className="btn out sm"
        style={{ width: "100%", marginTop: "10px" }}
        type="button"
        disabled={wait > 0}
        onClick={() => {
          setSentAt(Date.now());
          setWait(30);
          if (syncMode() === "remote") void requestReset(email).catch(() => undefined);
          toast(`Reset link sent to ${email}. It works for 30 minutes.`, { tone: "ok" });
        }}
      >
        {wait > 0 ? `Link sent. Send again in ${wait} s` : sentAt ? "Send the link again" : "Email me a reset link"}
      </button>
      <p style={{ fontWeight: "700", marginTop: "20px" }}>Lost your phone or authenticator</p>
      <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
        Use one of the 10 recovery codes you saved when you joined. Each works once.
      </p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          use();
        }}
      >
        <label className="lbl" style={{ marginTop: "10px" }}>
          Recovery code
          <Inp
            ref={field as React.Ref<HTMLInputElement>}
            value={code}
            onChange={(e) => {
              let v = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "");
              if (v.length === 5 && !v.includes("-")) v = `${v.slice(0, 4)}-${v.slice(4)}`;
              setCode(v.slice(0, 9));
              if (error) setError("");
            }}
            invalid={!!error}
            placeholder="XXXX-XXXX"
            type="text"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            enterKeyHint="go"
            style={{ height: "48px", gap: "8px" }}
            post={
              <button type="submit" className="btn ink sm" style={{ minHeight: 34, marginRight: -6 }}>
                Use
              </button>
            }
          />
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </label>
      </form>
    </>
  );
}
