import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { barsFor, onPlatform, platformFacts, setPlatform, type PlatformFacts } from "@shared/platform";
import { API_URL, SYNC_MODE, VARIANT } from "./config";

/**
 * What the VyapaarMate team sets in its console (Settings): company details, plan prices, the oldest
 * app version, a notice and what is paused. The app asks on launch, when it comes back to the front
 * and every five minutes, and keeps the last answer for a launch without a connection.
 */

const KEY = "vm.platform";
const HIDDEN = "vm.notice.hidden";
const EVERY_MS = 5 * 60_000;

let asked = false;
/** Whether the app has the team's settings, kept or fresh, or has waited long enough for them. */
let known = SYNC_MODE === "demo";
const KNOWN_WAIT_MS = 4_000;
const knownListeners = new Set<() => void>();
function setKnown() {
  if (known) return;
  known = true;
  for (const tell of knownListeners) tell();
}
const onKnown = (listener: () => void) => {
  knownListeners.add(listener);
  return () => void knownListeners.delete(listener);
};
export const usePlatformKnown = () => useSyncExternalStore(onKnown, () => known, () => known);

async function refresh() {
  const res = await fetch(`${API_URL}/api/v2/platform`, { credentials: "omit" }).catch(() => null);
  if (!res?.ok) return;
  const next = (await res.json().catch(() => null)) as PlatformFacts | null;
  if (!next) return;
  asked = true;
  setPlatform(next);
  void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
}

/** In the root layout: keeps the facts current while the app is open. */
export function usePlatformUpdates() {
  useEffect(() => {
    if (SYNC_MODE === "demo") return;
    void AsyncStorage.getItem(KEY)
      .then((kept) => {
        if (!kept) return;
        if (!asked) setPlatform(JSON.parse(kept) as PlatformFacts);
        setKnown();
      })
      .catch(() => undefined);
    void AsyncStorage.getItem(HIDDEN).then(showHidden).catch(() => undefined);
    void refresh().finally(setKnown);
    const late = setTimeout(setKnown, KNOWN_WAIT_MS);
    const timer = setInterval(() => AppState.currentState === "active" && void refresh(), EVERY_MS);
    const front = AppState.addEventListener("change", (state) => state === "active" && void refresh());
    return () => {
      clearTimeout(late);
      clearInterval(timer);
      front.remove();
    };
  }, []);
}

/** Everything the team set; the component renders again when it changes. */
export const usePlatform = () => useSyncExternalStore(onPlatform, platformFacts, platformFacts);

let hidden: string | null = null;
const listeners = new Set<() => void>();
function showHidden(id: string | null) {
  hidden = id;
  for (const tell of listeners) tell();
}

/** The person closed this notice; the next one shows again. */
export function hideNotice(id: string) {
  showHidden(id);
  void AsyncStorage.setItem(HIDDEN, id).catch(() => undefined);
}

const onHidden = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The lines above this app's screens: what is paused, then the team's notice unless it was closed. */
export function useBars() {
  const facts = usePlatform();
  const closed = useSyncExternalStore(onHidden, () => hidden, () => hidden);
  // A notice ends on time while the app stays open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return barsFor(VARIANT, now, facts).filter((bar) => !bar.canHide || bar.id !== closed);
}
