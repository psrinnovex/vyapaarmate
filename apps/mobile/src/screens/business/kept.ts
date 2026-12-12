import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * A small store kept on the phone (AsyncStorage), shared by every screen that reads it: the
 * registration answers (so an owner can stop and continue later) and settings kept on this phone.
 * The phone's copy loads once; changes made before it loads are kept on top of it.
 */
export function createKept<T extends object>(key: string, defaults: T, clean?: (merged: T, saved: Partial<T>) => T) {
  let value: T = defaults;
  let loaded = false;
  let loading: Promise<T> | null = null;
  /** Changes made before the saved copy arrived. */
  let early: Partial<T> = {};
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  const save = () => {
    void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
  };

  const load = () =>
    (loading ??= AsyncStorage.getItem(key)
      .then((raw) => {
        let saved: Partial<T> = {};
        try {
          saved = raw ? (JSON.parse(raw) as Partial<T>) : {};
        } catch {
          saved = {};
        }
        value = { ...defaults, ...saved, ...early };
        // A one-time clean-up of what an older version saved, written back so it runs once.
        if (raw && clean) {
          const cleaned = clean(value, saved);
          if (cleaned !== value) {
            value = cleaned;
            void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
          }
        }
      })
      .catch(() => undefined)
      .then(() => {
        loaded = true;
        early = {};
        emit();
        return value;
      }));

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    void load();
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    defaults,
    load,
    get: () => value,
    isLoaded: () => loaded,
    set(patch: Partial<T> | ((current: T) => Partial<T>)) {
      const change = typeof patch === "function" ? patch(value) : patch;
      value = { ...value, ...change };
      if (!loaded) early = { ...early, ...change };
      if (loaded) save();
      else void load().then(save);
      emit();
    },
    reset() {
      value = defaults;
      early = {};
      void AsyncStorage.removeItem(key).catch(() => undefined);
      emit();
    },
    useValue(): T {
      return useSyncExternalStore(subscribe, () => value, () => value);
    },
    /** True once the phone's saved copy has loaded. */
    useLoaded(): boolean {
      return useSyncExternalStore(subscribe, () => loaded, () => loaded);
    },
  };
}

export type Kept<T extends object> = ReturnType<typeof createKept<T>>;
