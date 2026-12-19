"use client";

import Link, { useRouter } from "@/ui/link";
import { useEffect, useRef, useState } from "react";
import { Icon, Inp, Otp, Qr, toast } from "@/ui/vm";
import { ApiError, finishTwoStepSetup, passwordSignIn, requestReset, twoStep, twoStepSetup, useAccount } from "@/features/sync/account";
import { download } from "@/screens/join/parts/pdf";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A01: email and password, then the two-step code. */
export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  const check = (field: "email" | "password", value: string) => {
    if (field === "email") return !value.trim() ? "Enter your email." : EMAIL.test(value.trim()) ? undefined : "Enter a full email address, like name@gmail.com.";
    return !value ? "Enter your password." : value.length < 8 ? "Team passwords have at least 8 characters. Check it and try again." : undefined;
  };

  const submit = () => {
    const next = { email: check("email", email), password: check("password", password) };
    setErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passRef.current?.focus();
    setBusy(true);
    passwordSignIn(email.trim().toLowerCase(), password, "admin")
      .then(() => router.push("/admin/sign-in/code", { transitionTypes: ["nav-forward"] }))
      .catch((error: Error) => {
        setBusy(false);
        setErrors({ password: error.message });
        passRef.current?.focus();
      });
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
        Email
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

type Setup = { secret: string; uri: string; ticket: string };

/**
 * A01b: the authenticator code. An admin who has no authenticator yet (a new admin account) adds one
 * here first and saves their recovery codes.
 */
export function TwoStepForm() {
  const [setup, setSetup] = useState<Setup | false | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  // Why asking failed (no internet, server down), with a way to ask again; not signed in shows the code form
  const [failed, setFailed] = useState("");
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    twoStepSetup()
      .then((r) => live && setSetup(r.needed ? { secret: r.secret, uri: r.uri, ticket: r.ticket } : false))
      .catch((error: ApiError) => {
        if (!live) return;
        if (error.status === 401) setSetup(false);
        else setFailed(error.message);
      });
    return () => {
      live = false;
    };
  }, [tries]);
  if (codes) return <RecoveryCodes codes={codes} />;
  if (setup) return <AddAuthenticator setup={setup} onDone={setCodes} />;
  if (failed) {
    return (
      <>
        <h1 className="d" style={{ fontSize: "32px", marginTop: "24px" }}>
          Enter the 6-digit code
        </h1>
        <p className="field-error" role="alert" style={{ marginTop: "12px" }}>
          {failed}
        </p>
        <button
          type="button"
          className="btn out lg"
          style={{ width: "100%", marginTop: "16px" }}
          onClick={() => {
            setFailed("");
            setTries((n) => n + 1);
          }}
        >
          Try again
        </button>
      </>
    );
  }
  if (setup === null) return <div aria-busy="true" style={{ minHeight: "320px" }} />;
  return <CodeForm />;
}

function CodeForm() {
  const router = useRouter();
  const { account } = useAccount();
  const [code, setCode] = useState("");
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
    twoStep(value)
      .then(() => {
        toast("Signed in, two-step is on", { tone: "ok" });
        router.push("/admin", { transitionTypes: ["nav-forward"] });
      })
      .catch((error: Error) => {
        setBusy(false);
        setError(error.message);
        box.current?.querySelector<HTMLInputElement>(".otp-cell")?.focus();
      });
  };

  return (
    <>
      <h1 className="d" style={{ fontSize: "32px", marginTop: "24px" }}>
        Enter the 6-digit code
      </h1>
      <p className="muted" style={{ fontSize: "15px", marginTop: "8px" }}>
        From the authenticator app on your phone, for {account?.email ?? ""}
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
      <p className="muted" style={{ fontSize: "14px", marginTop: "16px" }}>
        You stay signed in on this computer for 12 hours
      </p>
      <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: "20px" }} onClick={() => submit()} aria-busy={busy}>
        Sign in
      </button>
      <p style={{ fontSize: "15px", marginTop: "16px", textAlign: "center" }}>
        <Link style={{ fontWeight: "600" }} href="/admin/sign-in/lost" transitionTypes={["nav-forward"]}>
          Use a recovery code instead
        </Link>
      </p>
    </>
  );
}

/** A new admin's first sign-in: scan a new authenticator secret, then prove it with a code from the app. */
function AddAuthenticator({ setup, onDone }: { setup: Setup; onDone: (codes: string[]) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const submit = (value = code) => {
    if (busy) return;
    if (value.length < 6) {
      setError("Enter all 6 digits from your authenticator app.");
      box.current?.querySelector<HTMLInputElement>(".otp-cell:not(.filled)")?.focus();
      return;
    }
    setError("");
    setBusy(true);
    finishTwoStepSetup(setup.secret, setup.ticket, value)
      .then((data) => onDone(data.recoveryCodes))
      .catch((error: Error) => {
        setBusy(false);
        setError(error.message);
        box.current?.querySelector<HTMLInputElement>(".otp-cell")?.focus();
      });
  };

  return (
    <>
      <h1 className="d" style={{ fontSize: "32px", marginTop: "24px" }}>
        Turn on two-step sign-in
      </h1>
      <p className="muted" style={{ fontSize: "15px", marginTop: "8px" }}>
        Scan this with an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator
      </p>
      <div style={{ width: "184px", height: "184px", margin: "20px auto 0" }}>
        <Qr kind="shop" value={setup.uri} />
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "12px", textAlign: "center" }}>
        Can&apos;t scan it? Type this key in the app instead
      </p>
      <p className="num" style={{ fontSize: "16px", marginTop: "4px", textAlign: "center", wordSpacing: "4px", userSelect: "all" }}>
        {setup.secret.match(/.{1,4}/g)?.join(" ")}
      </p>
      <p style={{ fontWeight: "600", marginTop: "20px" }}>Then enter the 6-digit code the app shows</p>
      <div ref={box}>
        <Otp
          length={6}
          height={56}
          fontSize={28}
          label="6-digit code"
          style={{ marginTop: "8px" }}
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
      <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%", marginTop: "20px" }} onClick={() => submit()} aria-busy={busy}>
        Turn on two-step
      </button>
    </>
  );
}

/** The 10 recovery codes, shown once right after the authenticator is added (only their hashes are kept). */
function RecoveryCodes({ codes }: { codes: string[] }) {
  const router = useRouter();
  const { account } = useAccount();
  const text = `VyapaarMate team recovery codes for ${account?.email ?? ""}\nEach code signs you in once, if you lose your authenticator\n\n${codes.join("\n")}\n`;
  const done = () => {
    toast("Signed in, two-step is on", { tone: "ok" });
    router.push("/admin", { transitionTypes: ["nav-forward"] });
  };
  return (
    <>
      <h1 className="d" style={{ fontSize: "32px", marginTop: "24px" }}>
        Save your recovery codes
      </h1>
      <p className="muted" style={{ fontSize: "15px", marginTop: "8px" }}>
        Each code signs you in once if you lose your phone, and this is the only time they are shown
      </p>
      <ol className="num" style={{ listStyle: "none", padding: 0, margin: "16px 0 0", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "18px" }}>
        {codes.map((code) => (
          <li key={code} className="panel" style={{ padding: "8px 12px", textAlign: "center", userSelect: "all" }}>
            {code}
          </li>
        ))}
      </ol>
      <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
        <button
          type="button"
          className="btn out sm"
          onClick={() => download(new Blob([text], { type: "text/plain;charset=utf-8" }), "vyapaarmate-recovery-codes.txt")}
        >
          Download
        </button>
        <button
          type="button"
          className="btn out sm"
          onClick={() =>
            navigator.clipboard
              .writeText(text)
              .then(() => toast("Codes copied", { tone: "ok" }))
              .catch(() => toast("Could not copy them, download them instead", { tone: "bad" }))
          }
        >
          Copy
        </button>
      </div>
      <button type="button" className="btn signal lg" style={{ width: "100%", marginTop: "20px" }} onClick={done}>
        I saved them, continue
      </button>
    </>
  );
}

/** A23: reset link and recovery codes. */
export function LostAccess() {
  const router = useRouter();
  const { account } = useAccount();
  const [typed, setTyped] = useState<string | null>(null);
  const [emailError, setEmailError] = useState("");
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

  const remembered = account?.email ?? "";
  const email = (typed ?? remembered).trim().toLowerCase();
  const use = () => {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(clean)) {
      setError("Recovery codes look like 7KQ2-M9XD: 8 letters or numbers.");
      field.current?.focus();
      return;
    }
    twoStep(clean, true)
      .then((data) => {
        const left = data.recoveryCodesLeft ?? 0;
        toast(`Signed in with a recovery code, ${left} left, so make new ones in Settings soon`, { tone: "ok", ms: 4200 });
        router.push("/admin", { transitionTypes: ["nav-forward"] });
      })
      .catch((error: Error) => {
        setError(error.message);
        field.current?.focus();
      });
  };

  return (
    <>
      <label className="lbl" style={{ marginTop: "10px" }}>
        Email
        <Inp
          value={typed ?? remembered}
          onChange={(e) => {
            setTyped(e.target.value);
            if (emailError) setEmailError("");
          }}
          invalid={!!emailError}
          aria-describedby={emailError ? "lost-email-error" : undefined}
          type="email"
          inputMode="email"
          autoComplete="email"
          style={{ height: "48px", gap: "8px" }}
        />
        {emailError && (
          <p id="lost-email-error" className="field-error" role="alert">
            {emailError}
          </p>
        )}
      </label>
      <button
        className="btn out sm"
        style={{ width: "100%", marginTop: "10px" }}
        type="button"
        disabled={wait > 0}
        onClick={() => {
          if (!EMAIL.test(email)) return setEmailError("Enter the email you sign in with");
          setSentAt(Date.now());
          setWait(30);
          void requestReset(email).catch(() => undefined);
          toast(`Reset link sent to ${email}, it works for 30 minutes`, { tone: "ok" });
        }}
      >
        {wait > 0 ? `Link sent. Send again in ${wait} s` : sentAt ? "Send the link again" : "Email me a reset link"}
      </button>
      <p style={{ fontWeight: "600", marginTop: "20px" }}>Lost your phone or authenticator</p>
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
