"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { barsFor, onPlatform, platformFacts, setPlatform, type AppName, type PlatformFacts } from "@/features/platform";
import { demoDocument, localKey } from "@/features/sync/demo-scope";
import { useNow } from "@/features/sync/react";

const EVERY = 5 * 60 * 1000;

/** What the team set for the platform, live: the page's own copy first, then what the server says every few minutes. */
export const usePlatform = () => useSyncExternalStore(onPlatform, platformFacts, platformFacts);

/** Asks the server now: `fresh` skips the shared copy, right after an Admin changed something. */
export async function refreshPlatform(fresh = false) {
  const next = await fetch(`/api/v2/platform${fresh ? `?at=${Date.now()}` : ""}`)
    .then((res) => (res.ok ? (res.json() as Promise<PlatformFacts>) : null))
    .catch(() => null);
  if (next) setPlatform(next);
}

/** In the root layout: takes the settings the server made the page with before anything inside draws, then keeps them fresh. */
export function PlatformProvider({ facts, children }: { facts: PlatformFacts; children: React.ReactNode }) {
  useState(() => setPlatform(facts));
  useEffect(() => {
    let asked = 0;
    const ask = () => {
      if (document.hidden || Date.now() - asked < EVERY) return;
      asked = Date.now();
      void refreshPlatform();
    };
    ask();
    const timer = setInterval(ask, 60_000);
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, []);
  return children;
}

const HIDDEN = "vm.notice.hidden";
const nothing = () => () => undefined;
const hiddenNotice = () => {
  try {
    return localStorage.getItem(localKey(HIDDEN)) ?? "";
  } catch {
    return "";
  }
};

/** What the team tells everyone (Settings, Notice in the apps) and what is paused, above the page. */
export function NoticeBar({ app }: { app: AppName }) {
  const facts = usePlatform();
  // 0 until the page loads: a saved page can be older than the notice, or outlive it.
  const now = useNow();
  const saved = useSyncExternalStore(nothing, hiddenNotice, () => "");
  const [closed, setClosed] = useState("");
  if (!now || demoDocument) return null;
  return barsFor(app, now, facts)
    .filter((bar) => !bar.canHide || (bar.id !== saved && bar.id !== closed))
    .map((bar) => (
      <div key={bar.id} className="notice-bar vm" role="status">
        <span>{bar.text}</span>
        {bar.canHide && (
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              setClosed(bar.id);
              try {
                localStorage.setItem(localKey(HIDDEN), bar.id);
              } catch {
                // Private window: hidden until the page reloads.
              }
            }}
          >
            Hide
          </button>
        )}
      </div>
    ));
}
