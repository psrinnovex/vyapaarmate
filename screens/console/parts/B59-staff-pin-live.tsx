"use client";

import Link, { useRouter } from "@/ui/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon, toast } from "@/ui/vm";
import { syncMode } from "@/features/sync/runtime";
import { setLocal } from "./shop-ops-store";

interface Person {
  name: string;
  role: string;
  pin: string | null;
}

const PEOPLE: Person[] = [
  { name: "Lakshmi", role: "Cashier", pin: "2468" },
  { name: "Ravi", role: "Cashier", pin: "1357" },
  { name: "Venkata", role: "Owner, use your phone or password", pin: null }
];
const MAX_TRIES = 5;
const keyStyle = { height: "64px", borderRadius: "12px", background: "#f2f4f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "30px", width: "100%" } as const;

/**
 * The shared counter screen. Staff PINs are in the demo only: the server has no PINs yet, so on a
 * real shop each person signs in with the phone number the owner added to the team.
 */
export function StaffPinLive() {
  return syncMode() === "remote" ? <SignInEach /> : <StaffPinPad />;
}

function SignInEach() {
  return (
    <div className="vm ops ops-pin-stage" style={{ width: "100%", minHeight: "100dvh", background: "#f2f4f0", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px" }}>
      <div className="ops-pin-card" style={{ width: "100%", maxWidth: "560px", background: "#fff", borderRadius: "28px", padding: "40px", boxShadow: "0 30px 60px -40px rgba(0,0,0,.4)" }}>
        <h1 className="d" style={{ fontSize: "36px" }}>
          Who&apos;s at the counter?
        </h1>
        <p className="muted" style={{ fontSize: "16px", marginTop: "10px" }}>
          Each person signs in with the phone number the owner added to the team, and the shop sees who did what
        </p>
        <Link className="btn ink lg" href="/console/sign-in" transitionTypes={["nav-back"]} style={{ width: "100%", marginTop: "24px" }}>
          Sign in
        </Link>
        <p className="muted" style={{ fontSize: "14px", marginTop: "12px" }}>
          The owner adds people in More, Staff and roles
        </p>
      </div>
    </div>
  );
}

function StaffPinPad() {
  const router = useRouter();
  const [who, setWho] = useState(0);
  const [pin, setPin] = useState("");
  const [tries, setTries] = useState<Record<string, number>>({});
  const [wrong, setWrong] = useState(0);
  const [pressed, setPressed] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const people = useRef<(HTMLButtonElement | null)[]>([]);
  const person = PEOPLE[who];
  const used = tries[person.name] ?? 0;
  const locked = used >= MAX_TRIES;

  const press = useCallback(
    (key: string) => {
      if (!person.pin || locked) return;
      setPressed(key);
      window.setTimeout(() => setPressed(null), 120);
      if (key === "back") {
        setPin((p) => p.slice(0, -1));
        return;
      }
      if (pin.length >= 4) return;
      const next = pin + key;
      setPin(next);
      if (next.length < 4) return;
      if (next === person.pin) {
        setLocal(() => ({ person: person.name }));
        setSaid(`${person.name} signed in.`);
        toast(`${person.name} is at the counter`, { tone: "ok" });
        window.setTimeout(() => router.push("/console", { transitionTypes: ["nav-forward"] }), 250);
        return;
      }
      const n = used + 1;
      setTries((t) => ({ ...t, [person.name]: n }));
      setWrong((w) => w + 1);
      setSaid(n >= MAX_TRIES ? `${person.name}'s PIN is locked. The owner has been told.` : `Wrong PIN. ${MAX_TRIES - n} ${MAX_TRIES - n === 1 ? "try" : "tries"} left.`);
      window.setTimeout(() => setPin(""), 260);
    },
    [person, locked, used, router, pin]
  );

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const el = event.target as HTMLElement;
      if (el.matches?.("input, textarea") || event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        press(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        press("back");
      } else if (event.key === "Escape") {
        setPin("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  const choose = (i: number) => {
    setWho(i);
    setPin("");
    setSaid(PEOPLE[i].pin ? `${PEOPLE[i].name}, enter your PIN.` : "");
  };
  const onPeopleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const next = (who + (event.key === "ArrowDown" ? 1 : PEOPLE.length - 1)) % PEOPLE.length;
    choose(next);
    people.current[next]?.focus();
  };

  return (
    <div className="vm ops ops-pin-stage" style={{ width: "100%", minHeight: "900px", background: "#f2f4f0", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px" }}>
      <div className="ops-pin-card" style={{ width: "100%", maxWidth: "980px", background: "#fff", borderRadius: "28px", padding: "40px", display: "flex", flexWrap: "wrap", gap: "48px", boxShadow: "0 30px 60px -40px rgba(0,0,0,.4)" }}>
        <div style={{ flex: "1 1 300px", minWidth: 0 }}>
          <div className="board">
            <span className="loc" style={{ fontSize: "18px" }}>
              శ్రీ సాయి టిఫిన్స్
            </span>
            <span className="en" style={{ fontSize: "17px" }}>
              Sri Sai Tiffins
            </span>
          </div>
          <h1 className="d" style={{ fontSize: "40px", marginTop: "22px" }}>
            Who&apos;s at the counter?
          </h1>
          <p className="muted" style={{ fontSize: "16px", marginTop: "10px" }}>
            This screen is shared. Each person uses their own 4-digit PIN, so every sale and Received tap shows who did it.
          </p>
          <div role="radiogroup" aria-label="Who's at the counter" onKeyDown={onPeopleKey} style={{ display: "grid", gap: "8px", marginTop: "20px" }}>
            {PEOPLE.map((p, i) => {
              const on = i === who;
              return (
                <button
                  key={p.name}
                  ref={(el) => {
                    people.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  className={`ops-person ${on ? "slip" : "card"}`}
                  onClick={() => choose(i)}
                  style={{ padding: "12px", display: "flex", gap: "12px", alignItems: "center" }}
                >
                  <span
                    className="d"
                    style={{ width: "44px", height: "44px", borderRadius: "50%", background: on ? "#000" : "#f2f4f0", color: on ? "#1ec926" : "#000", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", flexShrink: 0 }}
                  >
                    {p.name[0]}
                  </span>
                  <span style={{ flex: "1" }}>
                    <b>{p.name}</b>
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {p.role}
                      {(tries[p.name] ?? 0) >= MAX_TRIES ? ", locked" : ""}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="muted" style={{ fontSize: "14px", marginTop: "16px" }}>
            Locks by itself after 10 minutes without use. Forgot your PIN? The owner or manager resets it from{" "}
            <Link href="/console/staff" transitionTypes={["nav-forward"]}>
              Staff and roles
            </Link>
            .
          </p>
        </div>
        <div style={{ flex: "1 1 280px", maxWidth: "360px", margin: "0 auto", minWidth: 0 }}>
          <p className="sr-only" role="status" aria-live="polite">
            {said}
          </p>
          {person.pin ? (
            <>
              <p className="d" style={{ fontSize: "22px", textAlign: "center" }}>
                {locked ? `${person.name}'s PIN is locked` : `${person.name}, enter your PIN`}
              </p>
              <div key={wrong} className="ops-pin" data-wrong={wrong ? "true" : undefined} aria-label={`${pin.length} of 4 digits entered`} role="img" style={{ display: "flex", gap: "14px", justifyContent: "center", margin: "22px 0 26px" }}>
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="ops-dot" data-on={i < pin.length} style={{ width: "18px", height: "18px", borderRadius: "50%", background: i < pin.length ? "#000" : "#dfe3dc" }} />
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }} aria-label="PIN pad">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"].map((k) =>
                  k === "" ? (
                    <span key="blank" />
                  ) : k === "back" ? (
                    <button key={k} type="button" className="ops-key" aria-label="Delete last digit" data-pressed={pressed === k} disabled={locked} onClick={() => press(k)} style={{ height: "64px", display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", borderRadius: 12 }}>
                      <Icon name="back" size={26} />
                    </button>
                  ) : (
                    <button key={k} type="button" className="num ops-key" data-pressed={pressed === k} disabled={locked} onClick={() => press(k)} style={keyStyle}>
                      {k}
                    </button>
                  )
                )}
              </div>
              <p className="muted" style={{ fontSize: "13px", textAlign: "center", marginTop: "16px" }}>
                {used && !locked ? `Wrong PIN. ${MAX_TRIES - used} ${MAX_TRIES - used === 1 ? "try" : "tries"} left. ` : ""}
                {locked ? "The owner has been told. They can reset it from Staff and roles." : "5 wrong tries locks this PIN and tells the owner."}
              </p>
              <p className="muted" style={{ fontSize: "12px", textAlign: "center", marginTop: "6px" }}>
                Demo PINs: Lakshmi 2468, Ravi 1357. You can type them on the keyboard.
              </p>
            </>
          ) : (
            <div style={{ textAlign: "center" }}>
              <p className="d" style={{ fontSize: "22px" }}>
                Venkata, sign in as the owner
              </p>
              <p className="muted" style={{ fontSize: "15px", marginTop: "10px" }}>
                Owners don&apos;t use a PIN on a shared screen. Sign in with your phone code or password.
              </p>
              <Link className="btn signal lg" style={{ width: "100%", marginTop: "20px" }} href="/console/sign-in" transitionTypes={["nav-forward"]}>
                Sign in as owner
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
