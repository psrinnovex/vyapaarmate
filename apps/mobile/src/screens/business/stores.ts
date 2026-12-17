import { useSyncExternalStore } from "react";
import { prefs, SYNC_MODE } from "@/sync";
import type { Lang } from "./alerts";
import { CLINIC_DOCTORS, SALON_PEOPLE, type Clinic, type Salon } from "./service-rules";

/**
 * Settings the sync model has no table for yet (staff hours, doctors, queue skips, booking notes,
 * the soundbox, who is at the counter). As on the website (screens/console/parts/local-store.ts)
 * they are kept on this device; here in AsyncStorage. They move to the shared model when it grows
 * these tables.
 */
export interface LocalStore<T> {
  get: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
  load: () => Promise<T>;
}

export function localStore<T extends object>(key: string, initial: T): LocalStore<T> {
  let value = initial;
  let changed = false;
  let loading: Promise<T> | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const load = () =>
    (loading ??= prefs.get(key).then((raw) => {
      // A change made before the saved copy arrived wins.
      if (raw && !changed) {
        try {
          value = { ...initial, ...(JSON.parse(raw) as Partial<T>) };
          emit();
        } catch {
          // A damaged copy: keep the defaults.
        }
      }
      return value;
    }));
  return {
    get: () => value,
    set(next) {
      value = typeof next === "function" ? (next as (prev: T) => T)(value) : next;
      changed = true;
      void prefs.set(key, JSON.stringify(value));
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      void load();
      return () => {
        listeners.delete(listener);
      };
    },
    load,
  };
}

export function useLocal<T>(store: LocalStore<T>) {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** A real shop starts with nobody: the demo's people and doctors never show on a real shop. */
const real = SYNC_MODE !== "demo";

/** The salon's people, their hours, walk-in assignments and notes for stylists. */
export const salonStore = localStore<Salon>("salon.v1", { people: real ? [] : SALON_PEOPLE, assigned: {}, notes: {} });

/** The clinic's doctors, which of them is on today's queue, and tokens the desk skipped. */
export const clinicStore = localStore<Clinic>("clinic.v1", { doctors: real ? [] : CLINIC_DOCTORS, onDuty: real ? "" : "d2", skipped: [] });

/** BA05: read Cashfree-confirmed payments aloud. */
export const soundboxStore = localStore<{ on: boolean; lang: Lang; last: { amount: number; payer: string; at: number } | null }>("soundbox.v1", { on: true, lang: "Telugu", last: null });

/** B59: who is at the shared counter screen (staff PINs stay on this device for now). */
export const counterPersonStore = localStore<{ person: string | null; at: number }>("counter-person.v1", { person: null, at: 0 });

/** BA04 shown once after the first sign-in on this phone. */
export const onboardingStore = localStore<{ permissionsAsked: boolean }>("onboarding.v1", { permissionsAsked: false });

/** B59: this person is at the counter now. */
export function setCounterPerson(person: string) {
  counterPersonStore.set({ person, at: Date.now() });
}
