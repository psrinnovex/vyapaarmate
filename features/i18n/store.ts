"use client";

import { useSyncExternalStore } from "react";
import { isLang, type Lang } from "./langs";

/**
 * The language this device shows, chosen by the person (never guessed). Kept in the browser and in
 * a cookie (vm_lang) so every tab and the next visit open in it; changing it switches every open
 * screen at once.
 */

const KEY = "vm.lang";
const listeners = new Set<() => void>();
let current: Lang | null = null;

export function getLang(): Lang {
  if (current) return current;
  try {
    const saved = localStorage.getItem(KEY);
    current = isLang(saved) ? saved : "en";
  } catch {
    current = "en";
  }
  return current;
}

export function setLang(next: Lang) {
  current = next;
  try {
    localStorage.setItem(KEY, next);
    document.cookie = `vm_lang=${next}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // Private mode: this visit only.
  }
  listeners.forEach((l) => l());
}

export function onLang(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLang(): Lang {
  return useSyncExternalStore(onLang, getLang, () => "en");
}

// Other tabs follow a change made in one.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY && isLang(e.newValue) && e.newValue !== current) {
      current = e.newValue;
      listeners.forEach((l) => l());
    }
  });
}
