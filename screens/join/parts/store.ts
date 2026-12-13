"use client";

import { useSyncExternalStore } from "react";
import { localKey } from "@/features/sync/demo-scope";

/**
 * A small store kept in localStorage, shared by every component that reads it and by other tabs.
 * The server (and the first client render) sees the defaults, so pages hydrate without mismatches.
 */
export function createStore<T extends object>(name: string, defaults: T, clean?: (merged: T, saved: Partial<T>) => T) {
  const key = localKey(name);
  let cache: T | null = null;
  let raw: string | null = null;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (typeof window === "undefined") return defaults;
    const now = window.localStorage.getItem(key);
    if (cache && now === raw) return cache;
    raw = now;
    try {
      const saved = now ? (JSON.parse(now) as Partial<T>) : null;
      cache = saved ? { ...defaults, ...saved } : defaults;
      // A one-time clean-up of what an older version saved; written back so it runs once.
      if (saved && clean) {
        const cleaned = clean(cache, saved);
        if (cleaned !== cache) {
          cache = cleaned;
          raw = JSON.stringify(cleaned);
          try {
            window.localStorage.setItem(key, raw);
          } catch {
            // Storage blocked: the cleaned copy lives for this visit.
          }
        }
      }
    } catch {
      cache = defaults;
    }
    return cache;
  };

  const emit = () => listeners.forEach((l) => l());

  const write = (next: T) => {
    cache = next;
    raw = JSON.stringify(next);
    try {
      window.localStorage.setItem(key, raw);
    } catch {
      // Storage full or blocked: keep the change for this visit.
    }
    emit();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  return {
    defaults,
    get: read,
    set(patch: Partial<T> | ((current: T) => Partial<T>)) {
      const current = read();
      write({ ...current, ...(typeof patch === "function" ? patch(current) : patch) });
    },
    replace: write,
    reset() {
      window.localStorage.removeItem(key);
      cache = null;
      raw = null;
      emit();
    },
    use(): T {
      return useSyncExternalStore(subscribe, read, () => defaults);
    }
  };
}

export type Store<T extends object> = ReturnType<typeof createStore<T>>;
