"use client";

import Link, { useRouter } from "@/ui/link";
import { useRef, useState } from "react";
import { askInvited, useInvited } from "@/features/invited";
import { usePlatform } from "@/features/platform-live";
import { useNow } from "@/features/sync/react";
import { cleanPhone, phonePattern } from "@/features/sync/model";
import { Act, Icon, Inp, Tick, toast } from "@/ui/vm";
import { DockPortal } from "./checkout";
import { FieldError } from "./kit";
import { peekAfterSignIn, sendCode, setAfterSignIn, setProfile, takeAfterSignIn, useShopState } from "./store";
import { codesByEmail, passwordSignIn, requestReset, resetPassword, useCodeRoutes } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { typedMobile } from "@/screens/join/parts/checks";
import { NotInvited } from "@/screens/site/parts/invite-check";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function phoneError(value: string) {
  const p = cleanPhone(value);
  if (!p) return "Enter your mobile number.";
  if (p.length !== 10) return "Enter a 10-digit Indian mobile number.";
  if (!phonePattern.test(p)) return "Indian mobile numbers start with 6, 7, 8 or 9.";
  return null;
}

function PhoneField({ value, onChange, error, onBlur, inputRef }: { value: string; onChange: (v: string) => void; error: string | null; onBlur: () => void; inputRef: React.Ref<HTMLInputElement> }) {
  return (
    <label className="lbl" style={{ marginTop: 14 }}>
      Mobile number
      <Inp
        ref={inputRef as React.Ref<HTMLInputElement | HTMLTextAreaElement>}
        value={value}
        onChange={(e) => onChange(typedMobile(e.target.value))}
        onBlur={onBlur}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="98765 43210"
        invalid={!!error}
        aria-describedby="err-phone"
        style={{ height: 48, gap: 8 }}
        pre={<span style={{ fontWeight: 600, paddingRight: 10, borderRight: "1px solid #dfe3dc" }}>+91</span>}
      />
      <FieldError id="err-phone">{error}</FieldError>
    </label>
  );
}

function emailError(value: string) {
  const v = value.trim();
  if (!v) return "Enter your email.";
  if (!emailPattern.test(v)) return "That doesn't look like an email address.";
  return null;
}

/** Email box for a sign-in code (phone codes are off until WhatsApp is set up). */
function EmailField({ value, onChange, error, onBlur, inputRef, hint }: { value: string; onChange: (v: string) => void; error: string | null; onBlur: () => void; inputRef: React.Ref<HTMLInputElement>; hint?: string }) {
  return (
    <label className="lbl" style={{ marginTop: 14 }}>
      Email
      <Inp
        ref={inputRef as React.Ref<HTMLInputElement | HTMLTextAreaElement>}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="name@gmail.com"
        invalid={!!error}
        aria-describedby={hint ? "err-email hint-email" : "err-email"}
        style={{ height: 48, gap: 8 }}
      />
      <FieldError id="err-email">{error}</FieldError>
      {hint && (
        <span className="hint" id="hint-email">
          {hint}
        </span>
      )}
    </label>
  );
}

/** Password box with a show/hide eye. */
function PasswordField({ label, value, onChange, error, id, autoComplete, onBlur, inputRef }: { label: string; value: string; onChange: (v: string) => void; error: string | null; id: string; autoComplete: string; onBlur?: () => void; inputRef?: React.Ref<HTMLInputElement> }) {
  const [shown, setShown] = useState(false);
  return (
    <label className="lbl" style={{ marginTop: 14 }}>
      {label}
      <Inp
        ref={inputRef as React.Ref<HTMLInputElement | HTMLTextAreaElement>}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        type={shown ? "text" : "password"}
        placeholder="••••••••"
        autoComplete={autoComplete}
        invalid={!!error}
        aria-describedby={`err-${id}`}
        style={{ height: 48, gap: 8 }}
        post={
          <button type="button" className="shop-plain" aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} onClick={() => setShown((s) => !s)} style={{ display: "flex", padding: 4, color: shown ? "#06702a" : "#000" }}>
            <Icon name={shown ? "eye" : "lock"} size={20} />
          </button>
        }
      />
      <FieldError id={`err-${id}`}>{error}</FieldError>
    </label>
  );
}

// ---------- C18 Sign in with a code ----------

export function SignIn({ adding }: { adding?: boolean }) {
  const router = useRouter();
  const { profile, loaded } = useShopState();
  // Until WhatsApp is set up, codes go to an email address instead of the phone.
  const routes = useCodeRoutes();
  // Someone who joined with an email gets the code there, also once phone codes are on.
  const [viaEmail, setViaEmail] = useState(false);
  const canSwitch = !adding && Boolean(routes?.phone && routes.email);
  const byEmail = codesByEmail(routes) || (canSwitch && viaEmail);
  // Before launch only people the team invited come in: the one they gave is filled in, and nobody else gets further.
  const { launch, paused } = usePlatform();
  const closed = !launch.open && syncMode() === "remote";
  const invited = useInvited() ?? "";
  const [typedPhone, setPhone] = useState<string | null>(null);
  const [typedEmail, setEmail] = useState<string | null>(null);
  const phone = typedPhone ?? (closed && !invited.includes("@") ? typedMobile(invited) : "");
  const email = typedEmail ?? (closed && invited.includes("@") ? invited : "");
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  // Sent here from checkout: the order waits and comes back after signing in (read once hydrated).
  const forOrder = loaded && peekAfterSignIn() === "/checkout";
  const ref = useRef<HTMLInputElement>(null);
  const check = () => (byEmail ? emailError(email) : phoneError(phone));
  const error = touched ? check() : null;
  const send = async () => {
    if (busy || (syncMode() === "remote" && !routes)) return;
    setTouched(true);
    setFailure(null);
    setRefused(false);
    if (check()) {
      ref.current?.focus();
      return;
    }
    if (closed) {
      setBusy(true);
      try {
        if (!(await askInvited(byEmail ? email : phone))) return setRefused(true);
      } catch (problem) {
        return setFailure((problem as Error).message);
      } finally {
        setBusy(false);
      }
    }
    // Adding a phone from the account page comes back to it; after an email sign-in it goes on to the shops
    if (adding && !peekAfterSignIn()) setAfterSignIn("/me");
    sendCode(byEmail ? email.trim().toLowerCase() : cleanPhone(phone), "signin");
    router.push("/checkout/verify", { transitionTypes: ["nav-forward"] });
  };
  if (adding && byEmail) {
    return (
      <div>
        <h1 className="d" style={{ fontSize: 40, marginTop: 14 }}>
          Add your phone
        </h1>
        <p style={{ fontSize: 16, marginTop: 10 }}>Adding a phone number opens later. For now you sign in with a code sent to your email</p>
        <Link className="btn signal lg" style={{ width: "100%", marginTop: 18 }} href="/me" transitionTypes={["nav-forward"]}>
          Go to your account
        </Link>
      </div>
    );
  }
  return (
    <div data-form>
      <img src="/clay/waving_hand.png" alt="" width={80} height={80} style={{ display: "block", width: 80, height: 80, marginTop: 4 }} />
      <h1 className="d" style={{ fontSize: 40, marginTop: 14 }}>
        {adding ? "Add your phone" : "Sign in"}
      </h1>
      <p style={{ fontSize: 16, marginTop: 10 }}>
        {adding ? "Add the number you order with once. Next time you sign in with a code instead of a password." : byEmail ? "Use your email. We send a 6-digit code to it." : "Use the phone number you order with. We send a 6-digit code on WhatsApp."}
      </p>
      {forOrder && !adding && (
        <p className="panel" role="status" style={{ marginTop: 14, padding: "10px 14px", fontSize: 14 }}>
          Sign in or create an account to place your order. Your cart is kept, and you come straight back to it.
        </p>
      )}
      {loaded && profile.signedIn && !adding && (
        <p className="panel" role="status" style={{ marginTop: 14, padding: "10px 14px", fontSize: 14 }}>
          You&apos;re signed in{profile.name ? ` as ${profile.name}` : ""}.{" "}
          <Link href="/me" transitionTypes={["nav-forward"]} style={{ fontWeight: 600 }}>
            Go to your account
          </Link>
        </p>
      )}
      <div style={{ marginTop: 10 }}>
        {byEmail ? (
          <EmailField value={email} onChange={setEmail} error={error} onBlur={() => email && setTouched(true)} inputRef={ref} />
        ) : (
          <PhoneField value={phone} onChange={setPhone} error={error} onBlur={() => phone && setTouched(true)} inputRef={ref} />
        )}
      </div>
      {canSwitch && (
        <Act
          onClick={() => {
            setViaEmail(!viaEmail);
            setTouched(false);
          }}
          style={{ fontWeight: 600, fontSize: 15, marginTop: 12, display: "inline-block" }}
        >
          {viaEmail ? "Use my mobile number instead" : "Joined with your email? Get the code there"}
        </Act>
      )}
      <FieldError id="err-send">{failure}</FieldError>
      {refused && (
        <div style={{ marginTop: 14 }}>
          <NotInvited who="customer" />
        </div>
      )}
      <button type="button" data-submit className={`btn signal lg${busy ? " busy" : ""}`} aria-busy={busy} style={{ width: "100%", marginTop: 18 }} onClick={() => void send()}>
        Send code
      </button>
      {!adding && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 24 }}>
            <hr className="rule" style={{ flex: 1 }} />
            <span className="muted" style={{ fontSize: 14 }}>
              or
            </span>
            <hr className="rule" style={{ flex: 1 }} />
          </div>
          <Link className="btn out lg" style={{ width: "100%", marginTop: 18 }} href="/signin/email" transitionTypes={["nav-forward"]}>
            <Icon name="mail" size={20} />
            Sign in with email and password
          </Link>
          {closed ? (
            !refused && (
              <p style={{ fontSize: 16, marginTop: 22, textAlign: "center" }}>
                Not invited yet?{" "}
                <Link style={{ fontWeight: 600 }} href="/pre-register?for=customer" transitionTypes={["nav-forward"]}>
                  Pre-register
                </Link>
              </p>
            )
          ) : (
            !paused.signups && (
              <p style={{ fontSize: 16, marginTop: 22, textAlign: "center" }}>
                New here?{" "}
                <Link style={{ fontWeight: 600 }} href="/signup" transitionTypes={["nav-forward"]}>
                  Create an account
                </Link>
              </p>
            )
          )}
          <p className="muted" style={{ fontSize: 15, marginTop: 8, textAlign: "center" }}>
            Own a shop?{" "}
            <Link style={{ fontWeight: 600 }} href="/console/sign-in" transitionTypes={["nav-forward"]}>
              Sign in to VyapaarMate Business
            </Link>
          </p>
        </>
      )}
    </div>
  );
}

// ---------- C18b Sign in with email ----------

function nameFromEmail(email: string) {
  return email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

export function SignInEmail() {
  const router = useRouter();
  const phoneCodesOff = codesByEmail(useCodeRoutes());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const errors = {
    email: !email.trim() ? "Enter your email." : !emailPattern.test(email.trim()) ? "That doesn't look like an email address." : null,
    password: !password ? "Enter your password." : password.length < 8 ? "Passwords here have at least 8 characters." : null
  };
  const show = (k: "email" | "password") => ((tried || touched[k]) && errors[k]) || null;
  const submit = () => {
    setTried(true);
    if (errors.email) return emailRef.current?.focus();
    if (errors.password) return passRef.current?.focus();
    const clean = email.trim().toLowerCase();
    if (syncMode() === "remote") {
      setBusy(true);
      passwordSignIn(clean, password, "customer")
        .then(({ account }) => {
          setBusy(false);
          setProfile((p) => ({ signedIn: true, email: clean, name: account.name || p.name || nameFromEmail(clean), phone: account.phone ?? p.phone, verified: account.phone ?? p.verified }));
          const after = takeAfterSignIn();
          if (after) {
            toast("Signed in", { tone: "ok" });
            router.push(after, { transitionTypes: ["nav-forward"] });
          } else if (account.phone || phoneCodesOff) {
            toast("Signed in", { tone: "ok" });
            router.push("/shops", { transitionTypes: ["nav-forward"] });
          } else {
            toast("Signed in. Add your phone number once, so you can use a code next time.", { tone: "ok", ms: 4500 });
            setAfterSignIn("/shops");
            router.push("/signin?add=phone", { transitionTypes: ["nav-forward"] });
          }
        })
        .catch((error: Error) => {
          setBusy(false);
          setFailure(error.message);
          passRef.current?.focus();
        });
      return;
    }
    let hasPhone = false;
    setProfile((p) => {
      hasPhone = !!p.phone;
      return { signedIn: true, email: clean, name: p.name || nameFromEmail(clean) };
    });
    const after = takeAfterSignIn();
    if (after) {
      toast("Signed in", { tone: "ok" });
      router.push(after, { transitionTypes: ["nav-forward"] });
    } else if (hasPhone) {
      toast("Signed in", { tone: "ok" });
      router.push("/shops", { transitionTypes: ["nav-forward"] });
    } else {
      toast("Signed in. Add your phone number once, so you can use a code next time.", { tone: "ok", ms: 4500 });
      setAfterSignIn("/shops");
      router.push("/signin?add=phone", { transitionTypes: ["nav-forward"] });
    }
  };
  return (
    <div data-form>
      <Link aria-label="Back" style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" }} href="/signin" transitionTypes={["nav-back"]}>
        <Icon name="back" size={22} />
      </Link>
      <img src="/clay/envelope.png" alt="" width={68} height={68} style={{ display: "block", width: 68, height: 68, marginTop: 6 }} />
      <h1 className="d" style={{ fontSize: 34, marginTop: 12 }}>
        Sign in with email
      </h1>
      <p style={{ fontSize: 16, marginTop: 10 }}>For accounts made with an email before phone sign-in arrived</p>
      <label className="lbl" style={{ marginTop: 22 }}>
        Email
        <Inp
          ref={emailRef as React.Ref<HTMLInputElement | HTMLTextAreaElement>}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => email && setTouched((t) => ({ ...t, email: true }))}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          invalid={!!show("email")}
          aria-describedby="err-email"
          style={{ height: 48, gap: 8 }}
        />
        <FieldError id="err-email">{show("email")}</FieldError>
      </label>
      <PasswordField label="Password" id="password" value={password} onChange={setPassword} error={show("password")} autoComplete="current-password" onBlur={() => password && setTouched((t) => ({ ...t, password: true }))} inputRef={passRef} />
      <p style={{ fontSize: 15, marginTop: 12 }}>
        <Link style={{ fontWeight: 600 }} href={`/reset-password${emailPattern.test(email.trim()) ? `?email=${encodeURIComponent(email.trim())}` : ""}`} transitionTypes={["nav-forward"]}>
          Forgot password?
        </Link>
      </p>
      <FieldError id="err-signin">{failure}</FieldError>
      <button type="button" data-submit className={`btn signal lg${busy ? " busy" : ""}`} aria-busy={busy} style={{ width: "100%", marginTop: 22 }} onClick={submit}>
        Sign in
      </button>
      <div className="panel" style={{ padding: "14px 16px", marginTop: 20, fontSize: 14, lineHeight: 1.5 }}>
        After you sign in we ask you to add your phone number once, so you can use the code next time.
      </div>
    </div>
  );
}

// ---------- C19 Create account ----------

export function CreateAccount() {
  const router = useRouter();
  const routes = useCodeRoutes();
  const byEmail = codesByEmail(routes);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [adult, setAdult] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const adultRef = useRef<HTMLSpanElement>(null);
  const errors = {
    name: name.trim().length < 2 ? "Add your name." : null,
    phone: byEmail ? null : phoneError(phone),
    email: byEmail ? emailError(email) : email.trim() && !emailPattern.test(email.trim()) ? "That doesn't look like an email address." : null,
    adult: adult ? null : "You need to be 18 or older to make an account."
  };
  const show = (k: keyof typeof errors) => ((tried || touched[k]) && errors[k]) || null;
  const submit = () => {
    if (syncMode() === "remote" && !routes) return;
    setTried(true);
    const first = (["name", "phone", "email", "adult"] as const).find((k) => errors[k]);
    if (first) {
      if (first === "adult") adultRef.current?.querySelector("input")?.focus();
      else ({ name: nameRef, phone: phoneRef, email: emailRef })[first].current?.focus();
      return;
    }
    if (byEmail) sendCode(email.trim().toLowerCase(), "signup", { name: name.trim() });
    else sendCode(cleanPhone(phone), "signup", { name: name.trim(), email: email.trim().toLowerCase() });
    router.push("/checkout/verify", { transitionTypes: ["nav-forward"] });
  };
  const blur = (k: string, v: string) => () => v && setTouched((t) => ({ ...t, [k]: true }));
  return (
    <div data-form>
      <Link aria-label="Back" style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" }} href="/signin" transitionTypes={["nav-back"]}>
        <Icon name="back" size={22} />
      </Link>
      <img src="/clay/smiling_face_with_smiling_eyes.png" alt="" width={64} height={64} style={{ display: "block", width: 64, height: 64, marginTop: 2 }} />
      <h1 className="d" style={{ fontSize: 34, marginTop: 10 }}>
        Create your account
      </h1>
      <p style={{ fontSize: 16, marginTop: 10 }}>It keeps your orders, bookings and receipts in one place</p>
      <label className="lbl" style={{ marginTop: 20 }}>
        Your name
        <Inp ref={nameRef as React.Ref<HTMLInputElement | HTMLTextAreaElement>} value={name} onChange={(e) => setName(e.target.value)} onBlur={blur("name", name)} autoComplete="name" invalid={!!show("name")} aria-describedby="err-name" style={{ height: 48, gap: 8 }} />
        <FieldError id="err-name">{show("name")}</FieldError>
      </label>
      {byEmail ? (
        <EmailField value={email} onChange={setEmail} error={show("email")} onBlur={blur("email", email)} inputRef={emailRef} hint="We send a 6-digit code here to check it is yours." />
      ) : (
        <>
          <PhoneField value={phone} onChange={setPhone} error={show("phone")} onBlur={blur("phone", phone)} inputRef={phoneRef} />
          <label className="lbl" style={{ marginTop: 14 }}>
            Email (optional)
            <Inp
              ref={emailRef as React.Ref<HTMLInputElement | HTMLTextAreaElement>}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={blur("email", email)}
              placeholder="For receipts by email"
              type="email"
              inputMode="email"
              autoComplete="email"
              invalid={!!show("email")}
              aria-describedby="err-email hint-email"
              style={{ height: 48, gap: 8 }}
            />
            <FieldError id="err-email">{show("email")}</FieldError>
            <span className="hint" id="hint-email">
              We never send ads to this address.
            </span>
          </label>
        </>
      )}
      <span ref={adultRef} style={{ display: "block", marginTop: 18 }}>
        <Tick on={adult} onChange={(on) => (setAdult(on), setTouched((t) => ({ ...t, adult: true })))}>
          <span>I am 18 or older</span>
        </Tick>
      </span>
      <FieldError id="err-adult">{show("adult")}</FieldError>
      <button type="button" data-submit hidden onClick={submit} />
      <DockPortal>
        <button type="button" className="btn signal lg" style={{ width: "100%" }} onClick={submit}>
          Send code
        </button>
        <p className="muted" style={{ fontSize: 13, textAlign: "center" }}>
          By continuing you agree to the <Link href="/terms">Terms</Link> and the <Link href="/privacy">Privacy notice</Link>.
        </p>
      </DockPortal>
    </div>
  );
}

// ---------- C20 Reset password ----------

export function ResetPassword({ initialEmail }: { initialEmail?: string }) {
  const { profile } = useShopState();
  const [email, setEmail] = useState<string | null>(initialEmail ?? null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const now = useNow(1_000);
  const value = email ?? profile.email ?? "";
  const error = touched ? (!value.trim() ? "Enter the email on your account." : !emailPattern.test(value.trim()) ? "That doesn't look like an email address." : null) : null;
  const send = () => {
    setTouched(true);
    if (!emailPattern.test(value.trim())) return ref.current?.focus();
    setSentAt(Date.now());
    if (syncMode() === "remote") void requestReset(value.trim().toLowerCase()).catch(() => undefined);
    toast("Reset link sent", { tone: "ok" });
  };
  const wait = sentAt ? Math.max(0, 30 - Math.floor((now - sentAt) / 1000)) : 0;
  return (
    <div data-form>
      <Link aria-label="Back" style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" }} href="/signin/email" transitionTypes={["nav-back"]}>
        <Icon name="back" size={22} />
      </Link>
      <img src="/clay/key.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72, marginTop: 6 }} />
      <h1 className="d" style={{ fontSize: 34, marginTop: 12 }}>
        Reset your password
      </h1>
      <p style={{ fontSize: 16, marginTop: 10 }}>Enter the email on your account. We send a link that works for 30 minutes.</p>
      <label className="lbl" style={{ marginTop: 22 }}>
        Email
        <Inp
          ref={ref as React.Ref<HTMLInputElement | HTMLTextAreaElement>}
          value={value}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => value && setTouched(true)}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          invalid={!!error}
          aria-describedby="err-email"
          style={{ height: 48, gap: 8 }}
        />
        <FieldError id="err-email">{error}</FieldError>
      </label>
      <button type="button" data-submit className="btn signal lg" style={{ width: "100%", marginTop: 18 }} onClick={send} disabled={wait > 0}>
        {sentAt ? (wait > 0 ? `Send again in 0:${String(wait).padStart(2, "0")}` : "Send another link") : "Send reset link"}
      </button>
      {sentAt && (
        <div className="panel" role="status" style={{ padding: "14px 16px", marginTop: 22, fontSize: 14, lineHeight: 1.5, background: "#e7f8e5", color: "#06702a" }}>
          <p style={{ display: "flex", gap: 10 }}>
            <Icon name="check" size={18} />
            <span>
              <b>Link sent.</b> Check your inbox and spam folder. Nothing arrived in 2 minutes?{" "}
              {wait > 0 ? (
                <span>Send again in 0:{String(wait).padStart(2, "0")}</span>
              ) : (
                <Act style={{ fontWeight: 600 }} onClick={send}>
                  Send again
                </Act>
              )}
            </span>
          </p>
          {syncMode() !== "remote" && (
            <p style={{ marginTop: 8, color: "#0b5cad" }}>
              Demo: no email is sent.{" "}
              <Link href={`/reset-password/new?email=${encodeURIComponent(value.trim())}`} transitionTypes={["nav-forward"]} style={{ fontWeight: 600, color: "inherit" }}>
                Open the reset link
              </Link>
            </p>
          )}
        </div>
      )}
      <p style={{ fontSize: 15, marginTop: 22 }}>
        Signed up with your phone? You don&apos;t need a password.{" "}
        <Link style={{ fontWeight: 600 }} href="/signin" transitionTypes={["nav-forward"]}>
          Use a code instead
        </Link>
      </p>
    </div>
  );
}

// ---------- C20b New password ----------

function strength(p: string) {
  if (p.length < 10) return { score: Math.min(1, p.length ? 1 : 0), word: p.length ? "Too short." : "" };
  let score = 2;
  if (p.length >= 14 || /\s/.test(p)) score++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p) && /[\d\W]/.test(p)) score++;
  return { score, word: score >= 4 ? "Strong." : score === 3 ? "Good." : "Fair." };
}

export function NewPassword({ email: given, token }: { email?: string; token?: string }) {
  const router = useRouter();
  const { profile } = useShopState();
  const email = given || profile.email || "your account";
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const second = useRef<HTMLInputElement>(null);
  const s = strength(password);
  const errors = {
    password: password.length < 10 ? "Use at least 10 characters." : null,
    again: !again ? "Type the password again." : again !== password ? "The two passwords don't match." : null
  };
  const submit = () => {
    setTried(true);
    if (errors.password) return first.current?.focus();
    if (errors.again) return second.current?.focus();
    if (syncMode() === "remote") {
      if (!token) return setFailure("Open the link from the email again; this page needs it.");
      setBusy(true);
      resetPassword(token, password)
        .then(({ account, next }) => {
          setBusy(false);
          if (account.role === "admin") return router.push(next ? "/admin/sign-in/code" : "/admin", { transitionTypes: ["nav-forward"] });
          if (account.role === "owner" || account.role === "staff") return router.push("/console", { transitionTypes: ["nav-forward"] });
          setProfile((p) => ({ signedIn: true, email: account.email ?? given ?? p.email, name: account.name || p.name, phone: account.phone ?? p.phone, verified: account.phone ?? p.verified }));
          toast("Password saved. You're signed in.", { tone: "ok" });
          router.push("/shops", { transitionTypes: ["nav-forward"] });
        })
        .catch((error: Error) => {
          setBusy(false);
          setFailure(error.message);
        });
      return;
    }
    setProfile((p) => ({ signedIn: true, email: given || p.email, name: p.name || (given ? nameFromEmail(given) : p.name) }));
    toast("Password saved. You're signed in.", { tone: "ok" });
    router.push("/shops", { transitionTypes: ["nav-forward"] });
  };
  return (
    <div data-form>
      <img src="/clay/locked.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72, marginTop: 8 }} />
      <h1 className="d" style={{ fontSize: 34, marginTop: 14 }}>
        Choose a new password
      </h1>
      <p className="muted" style={{ fontSize: 16, marginTop: 10 }}>
        For {email}
      </p>
      <PasswordField label="New password" id="new" value={password} onChange={setPassword} error={tried ? errors.password : null} autoComplete="new-password" inputRef={first} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginTop: 10 }} aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} style={{ height: 5, borderRadius: 3, background: i <= s.score ? (s.score <= 1 ? "#c21f1f" : s.score === 2 ? "#8a5a00" : "#06702a") : "#dfe3dc", transition: "background-color var(--t2) var(--ease)" }} />
        ))}
      </div>
      <p className="muted" style={{ fontSize: 14, marginTop: 6 }} aria-live="polite">
        {s.word} At least 10 characters; a phrase works well.
      </p>
      <PasswordField label="Type it again" id="again" value={again} onChange={setAgain} error={tried || (again.length >= password.length && again) ? errors.again : null} autoComplete="new-password" inputRef={second} />
      <div className="panel" style={{ padding: "14px 16px", marginTop: 18, fontSize: 14, lineHeight: 1.5 }}>
        Saving signs you out on your other phones and computers.
      </div>
      <FieldError id="err-reset">{failure}</FieldError>
      <button type="button" data-submit hidden onClick={submit} />
      <DockPortal>
        <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} aria-busy={busy} style={{ width: "100%" }} onClick={submit}>
          Save and sign in
        </button>
      </DockPortal>
    </div>
  );
}
