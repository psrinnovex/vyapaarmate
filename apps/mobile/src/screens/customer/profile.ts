import { useSyncExternalStore } from "react";
import { prefs } from "@/sync";
import type { ConsentChoice } from "./account-data";

/**
 * What this phone remembers for the customer that the server has no table for yet (as the
 * website keeps it in localStorage, screens/shop/parts/store.ts): saved shops, per-shop consent
 * switches and their history, notification settings, data requests and a name typed in Edit
 * profile. Kept in AsyncStorage (prefs "profile"); loaded once, then changed here.
 *
 * The shop page (C01) saves a shop with `toggleSaved(shopId)` and reads `useProfile().saved`.
 */
export interface LocalProfile {
  saved: string[];
  consent: Record<string, ConsentChoice>;
  consentLog: { shop: string; what: string; on: boolean; at: number }[];
  settings: { updates: boolean; queue: boolean; reminders: boolean };
  requests: { at: number }[];
  /** A name typed in Edit profile (the server keeps the one given at sign-up). */
  name: string;
}

export const emptyProfile: LocalProfile = {
  saved: [],
  consent: {},
  consentLog: [],
  settings: { updates: true, queue: true, reminders: true },
  requests: [],
  name: "",
};

type State = { loaded: boolean; profile: LocalProfile };

const KEY = "profile";
let state: State = { loaded: false, profile: emptyProfile };
let started = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Reads a saved profile, filling in anything an older version didn't have. */
export function parseProfile(raw: string | null): LocalProfile {
  if (!raw) return emptyProfile;
  try {
    const saved = JSON.parse(raw) as Partial<LocalProfile>;
    return { ...emptyProfile, ...saved, settings: { ...emptyProfile.settings, ...saved.settings } };
  } catch {
    return emptyProfile;
  }
}

function start() {
  if (started) return;
  started = true;
  void prefs.get(KEY).then((raw) => {
    // A change made before loading finished wins over what was stored.
    state = { loaded: true, profile: state.loaded ? state.profile : parseProfile(raw) };
    emit();
  });
}

export function useProfile(): State {
  return useSyncExternalStore(
    (listener) => {
      start();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => state
  );
}

export function getProfile() {
  start();
  return state.profile;
}

export function setProfile(patch: Partial<LocalProfile> | ((p: LocalProfile) => Partial<LocalProfile>)) {
  start();
  const next = { ...state.profile, ...(typeof patch === "function" ? patch(state.profile) : patch) };
  state = { loaded: true, profile: next };
  emit();
  void prefs.set(KEY, JSON.stringify(next));
}

/** Saves or forgets a shop (the heart on C01, the list on C23). Returns whether it is saved now. */
export function toggleSaved(shopId: string): boolean {
  const on = !getProfile().saved.includes(shopId);
  setProfile((p) => ({ saved: on ? [...p.saved, shopId] : p.saved.filter((id) => id !== shopId) }));
  return on;
}

/** After deleting the account: nothing of it stays on the phone. */
export function clearProfile() {
  state = { loaded: true, profile: emptyProfile };
  emit();
  void prefs.remove(KEY);
}
