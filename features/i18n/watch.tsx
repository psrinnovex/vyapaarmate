"use client";

import { useEffect } from "react";
import { apply, learn, start } from "./engine";
import { getLang, onLang } from "./store";
import type { Lang } from "./langs";
import { demoDocument } from "@/features/sync/demo-scope";

/**
 * Keeps every screen in the chosen language, live (features/i18n/engine). Mounted once in the root
 * layout. Words the built-in dictionary lacks come, in order, from this browser's saved words, the
 * shared cache on the server (one CDN-cached request per language) and, for phrases nobody has
 * asked for yet, one small request that translates them once for everyone. On desktop Chrome the
 * browser's own translator fills what is still missing, on the device.
 */

const SAVED = (lang: Lang) => `vm.tr.${lang}`;
const MAX_SAVED = 4000;

function saved(lang: Lang): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SAVED(lang)) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function save(lang: Lang, words: Record<string, string>) {
  try {
    const all = { ...saved(lang), ...words };
    const keys = Object.keys(all);
    if (keys.length > MAX_SAVED) for (const k of keys.slice(0, keys.length - MAX_SAVED)) delete all[k];
    localStorage.setItem(SAVED(lang), JSON.stringify(all));
  } catch {
    // Full or private: words stay for this visit.
  }
}

type DeviceTranslator = { translate(text: string): Promise<string> };
type TranslatorApi = { availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>; create(o: { sourceLanguage: string; targetLanguage: string }): Promise<DeviceTranslator> };
const deviceApi = () => (typeof self !== "undefined" ? ((self as unknown as { Translator?: TranslatorApi }).Translator ?? null) : null);
const devices = new Map<Lang, DeviceTranslator | null>();

/** Gets the browser's on-device translator ready; call it from a tap (a language button), since a first download needs one. */
export async function prepareDevice(lang: Lang) {
  const api = deviceApi();
  if (!api || lang === "en" || devices.has(lang)) return;
  try {
    const state = await api.availability({ sourceLanguage: "en", targetLanguage: lang });
    devices.set(lang, state === "unavailable" ? null : await api.create({ sourceLanguage: "en", targetLanguage: lang }));
  } catch {
    devices.set(lang, null);
  }
}

export function LangWatch() {
  useEffect(() => {
    let lang = getLang();
    let queue = new Set<string>();
    const asked = new Set<string>();
    let timer = 0;
    // Demo pages send nothing to VyapaarMate, so their words come only from the kept list and this device
    let serverOff = demoDocument;
    const fetched = new Set<Lang>();

    const flush = async () => {
      timer = 0;
      const forLang = lang;
      const texts = [...queue].slice(0, 60);
      queue = new Set([...queue].slice(60));
      if (!texts.length || forLang === "en") return;
      let words: Record<string, string> = {};
      if (!serverOff) {
        const res = await fetch("/api/v2/i18n", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: forLang, texts }) }).catch(() => null);
        if (res?.status === 429 || (res && res.status >= 500)) serverOff = true;
        words = res?.ok ? (((await res.json().catch(() => ({}))) as { words?: Record<string, string> }).words ?? {}) : {};
      }
      const device = devices.get(forLang);
      if (device) {
        for (const t of texts) {
          if (words[t]) continue;
          const out = await device.translate(t).catch(() => "");
          if (out && out !== t) words[t] = out;
        }
      }
      if (Object.keys(words).length) {
        save(forLang, words);
        learn(words, forLang);
      }
      if (queue.size) timer = window.setTimeout(() => void flush(), 400);
    };

    const miss = (key: string) => {
      if (lang === "en" || asked.has(`${lang}:${key}`)) return;
      asked.add(`${lang}:${key}`);
      queue.add(key);
      if (!timer) timer = window.setTimeout(() => void flush(), 600);
    };

    const switchTo = async (next: Lang) => {
      lang = next;
      queue.clear();
      const done = await apply(next);
      // The early script in the root layout hid the page until its words were in place.
      document.documentElement.removeAttribute("data-lang-wait");
      if (!done || next === "en") return;
      learn(saved(next), next);
      if (!fetched.has(next)) {
        fetched.add(next);
        void fetch(`/api/v2/i18n?lang=${next}`)
          .then((r) => (r.ok ? (r.json() as Promise<{ words?: Record<string, string> }>) : null))
          .then((d) => {
            if (d?.words && Object.keys(d.words).length) {
              save(next, d.words);
              learn(d.words, next);
            }
          })
          .catch(() => undefined);
      }
    };

    // After the page has been drawn and React has taken it over, never during. A visit in an
    // Indian language starts at once (the page is waiting for it); English waits for a quiet moment.
    const begin = () => {
      start(miss);
      if (lang !== "en") void switchTo(lang);
    };
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const waiting = lang !== "en";
    const handle = waiting ? (begin(), 0) : idle ? idle(begin, { timeout: 600 }) : window.setTimeout(begin, 200);
    const stop = onLang(() => {
      const next = getLang();
      if (next !== lang) void switchTo(next);
    });
    return () => {
      stop();
      if (!idle && !waiting) window.clearTimeout(handle);
      if (timer) window.clearTimeout(timer);
    };
  }, []);
  return null;
}
