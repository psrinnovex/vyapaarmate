"use client";

import { useSyncExternalStore } from "react";
import { localKey } from "@/features/sync/demo-scope";

/**
 * Settings the demo sync model has no table for yet (staff hours, doctors, queue skips, booking
 * notes). Kept in this browser's storage and shared between its tabs, so the reception and the
 * waiting-room TV agree. Moves to features/sync when the model grows these tables.
 */
export interface LocalStore<T> {
  get: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
  initial: T;
}

export function localStore<T>(name: string, initial: T): LocalStore<T> {
  const key = localKey(name);
  let raw: string | null | undefined;
  let cache: T = initial;
  const listeners = new Set<() => void>();
  const get = () => {
    if (typeof window === "undefined") return initial;
    let now: string | null = null;
    try {
      now = localStorage.getItem(key);
    } catch {
      return cache;
    }
    if (now !== raw) {
      raw = now;
      try {
        cache = now ? { ...initial, ...JSON.parse(now) } : initial;
      } catch {
        cache = initial;
      }
    }
    return cache;
  };
  const set = (next: T | ((prev: T) => T)) => {
    const value = typeof next === "function" ? (next as (p: T) => T)(get()) : next;
    const text = JSON.stringify(value);
    try {
      localStorage.setItem(key, text);
    } catch {
      // Storage blocked: keep the change for this visit.
    }
    raw = text;
    cache = value;
    listeners.forEach((l) => l());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };
  return { get, set, subscribe, initial };
}

export function useLocal<T>(store: LocalStore<T>) {
  return useSyncExternalStore(store.subscribe, store.get, () => store.initial);
}
