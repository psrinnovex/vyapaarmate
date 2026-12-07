import { useSyncExternalStore } from "react";
import { prefs } from "@/sync";

/**
 * Whether this phone has been through the first-run pages (CA02 welcome, CA03 language, CA04
 * location, CA05 updates). null until AsyncStorage answers.
 */
let welcomed: boolean | null = null;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function start() {
  if (started) return;
  started = true;
  void prefs.get("welcomed").then((value) => {
    if (welcomed === null) welcomed = Boolean(value);
    emit();
  });
}

export function useWelcomed() {
  return useSyncExternalStore(
    (listener) => {
      start();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => welcomed,
    () => welcomed,
  );
}

/** The first-run pages are done: Home opens straight away from now on. */
export function markWelcomed() {
  welcomed = true;
  void prefs.set("welcomed", new Date().toISOString());
  emit();
}

/** The language codes CA03 saves in prefs "language" (C29 shows the name). */
export const LANGUAGE_CHOICES = [
  { code: "en", name: "English", english: "English", script: null },
  { code: "te", name: "తెలుగు", english: "Telugu", script: "te" },
  { code: "kn", name: "ಕನ್ನಡ", english: "Kannada", script: "kn" },
  { code: "hi", name: "हिन्दी", english: "Hindi", script: "hi" },
] as const;
