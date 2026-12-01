"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Sheet, Switch, toast } from "@/ui/vm";

/**
 * W22 cookie and analytics choice. Asked once, on the first visit; the answer is kept in this
 * browser ("vm.consent") and announced with a "vm:consent" event, so analytics can start only
 * after a yes.
 */
const KEY = "vm.consent";
type Consent = { analytics: boolean; at: number };

const listeners = new Set<() => void>();
function read(): Consent | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Consent) : null;
  } catch {
    return null;
  }
}
const SERVER = "server";
let cache: string | null | undefined;
function snapshot(): string | null {
  if (cache === undefined) {
    try {
      cache = localStorage.getItem(KEY);
    } catch {
      cache = null;
    }
  }
  return cache ?? null;
}
function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = e.newValue;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveConsent(analytics: boolean) {
  const value: Consent = { analytics, at: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Blocked storage: the choice holds for this visit only.
  }
  cache = JSON.stringify(value);
  listeners.forEach((l) => l());
  window.dispatchEvent(new CustomEvent("vm:consent", { detail: value }));
}

/** "chosen" once a choice exists; "unknown" until the browser has been asked. */
function useConsent() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => SERVER);
  if (raw === SERVER) return { state: "unknown" as const, analytics: false };
  if (raw === null) return { state: "unset" as const, analytics: false };
  return { state: "chosen" as const, analytics: !!read()?.analytics };
}

/** The choices panel: two switches and two buttons, as on the board. */
export function CookiePanel({ onDone, inDialog = false }: { onDone?: () => void; inDialog?: boolean }) {
  const consent = useConsent();
  const [draft, setAnalytics] = useState<boolean | null>(null);
  const analytics = draft ?? consent.analytics;
  const save = (on: boolean, words: string) => {
    saveConsent(on);
    setAnalytics(on);
    toast(words, { tone: "ok" });
    onDone?.();
  };
  return (
    <div>
      <p className="d" style={{ fontSize: 28 }} id={inDialog ? "cookie-title" : undefined}>
        Your choices on this website
      </p>
      <p style={{ fontSize: 16, marginTop: 8 }}>Analytics stay off unless you turn them on.</p>
      <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
        <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
          <b style={{ fontWeight: 600 }}>Needed to work</b>
          <br />
          <span className="muted" style={{ fontSize: 14 }}>
            Sign-in, language, your cart. Always on.
          </span>
        </span>
        <Switch on label="Needed to work, always on" disabled />
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0" }}>
        <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
          <b style={{ fontWeight: 600 }}>Analytics</b>
          <br />
          <span className="muted" style={{ fontSize: 14 }}>
            Which pages are used, to improve them. No ads, no selling data.
          </span>
        </span>
        <Switch on={analytics} onChange={setAnalytics} label="Analytics" />
      </div>
      <div className="s-stack-btns" style={{ display: "flex", gap: 10, marginTop: 18 }}>
        <button type="button" className="btn ink lg" onClick={() => save(analytics, analytics ? "Saved: analytics on" : "Saved: analytics off")}>
          Save choices
        </button>
        <button type="button" className="btn out lg" onClick={() => save(true, "Saved: analytics on")}>
          Allow analytics
        </button>
      </div>
      {consent.state === "chosen" && !inDialog && (
        <p className="hint" style={{ marginTop: 14 }}>
          Your current choice: analytics {consent.analytics ? "on" : "off"}. You can change it here any time.
        </p>
      )}
    </div>
  );
}

/** The bar at the bottom of the first visit, and the "Choose" dialog. */
export function CookieChoice() {
  const consent = useConsent();
  const path = usePathname();
  const reduce = useReducedMotion();
  const [choosing, setChoosing] = useState(false);
  const show = consent.state === "unset" && path !== "/cookies";
  return (
    <>
      <AnimatePresence>
        {show && !choosing && (
          <motion.div
            key="bar"
            className="s-cookie-bar vm night"
            role="region"
            aria-label="Cookie choice"
            initial={reduce ? false : { y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32, delay: reduce ? 0 : 0.8 }}
          >
            <span style={{ flex: "1 1 520px", fontSize: 16 }}>We use only what the site needs to work. May we also measure visits to improve it?</span>
            <span className="s-cookie-actions" style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn signal sm" onClick={() => saveConsent(true)}>
                Yes, allow
              </button>
              <button type="button" className="btn night sm" onClick={() => saveConsent(false)}>
                No thanks
              </button>
              <button type="button" className="btn ghost sm" style={{ color: "#fff" }} onClick={() => setChoosing(true)}>
                Choose
              </button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <Sheet open={choosing} onClose={() => setChoosing(false)} label="Your choices on this website" dialog>
        <CookiePanel inDialog onDone={() => setChoosing(false)} />
      </Sheet>
    </>
  );
}
