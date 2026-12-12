import catalog from "@/features/i18n/catalog.json";
import { COLUMN, isLang, type Lang } from "@/features/i18n/langs";
import { wordsOf } from "@/features/i18n/words";
import { query } from "@/server/db";

/**
 * The shared translation cache. Each English UI phrase (features/i18n/catalog.json, and nothing
 * else, so names, notes and numbers never leave the app) is translated once per language and kept
 * in vm.translation for everyone. Phrases the hand-checked dictionaries already have (features/i18n
 * words) are never sent anywhere.
 *
 * New phrases are translated by, in order: Bhashini, the Government of India's translation service
 * for Indian languages (BHASHINI_API_KEY), or Google Cloud Translation (GOOGLE_CLOUD_TRANSLATION_API_KEY).
 * Without either, only words already kept (or added by the team) are served.
 *
 * Cost guards: only catalog phrases, each language once; a paid service is called only while the
 * cache table answers (so nothing is paid for twice), and each server stops for the day after
 * TRANSLATE_MAX_CHARS_DAY characters (default 300,000, about ₹500 at Google's list price, after its
 * free 500,000 a month). The whole catalog in all eight languages is about 750,000 characters, once.
 */

const ALLOWED = new Set<string>(catalog as string[]);
const memory = new Map<Lang, { at: number; ok: boolean; words: Record<string, string> }>();
const MEMORY_MS = 10 * 60_000;
const handChecked = new Map<Lang, Set<string>>();

export const translatable = (text: string) => ALLOWED.has(text);

/** Phrases a language already has from the hand-checked dictionaries (served with the page, never sent). */
function hand(lang: Exclude<Lang, "en">) {
  let set = handChecked.get(lang);
  if (!set) handChecked.set(lang, (set = new Set(Object.keys(wordsOf(lang)))));
  return set;
}

/** Every kept translation for a language, and whether the cache table answered (10 minutes per server). */
async function kept(lang: Lang) {
  const hit = memory.get(lang);
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit;
  let ok = true;
  const rows = await query<{ source: string; target: string }>("SELECT source, target FROM vm.translation WHERE lang = $1", [lang]).catch(() => {
    ok = false;
    return [];
  });
  const words: Record<string, string> = {};
  for (const r of rows) words[r.source] = r.target;
  const entry = { at: Date.now(), ok, words };
  memory.set(lang, entry);
  return entry;
}

/** Every kept translation for a language. */
export async function allWords(lang: Lang): Promise<Record<string, string>> {
  return (await kept(lang)).words;
}

// ---------------------------------------------------------------- services

type Service = (lang: Lang, texts: string[]) => Promise<(string | null)[] | null>;

const BHASHINI_URL = () => process.env.BHASHINI_URL?.trim() || "https://dhruva-api.bhashini.gov.in/services/inference/pipeline";
const BHASHINI_SERVICE = () => process.env.BHASHINI_SERVICE_ID?.trim() || "ai4bharat/indictrans-v2-all-gpu--t4";

/** Bhashini translation for a few phrases; null when it isn't set up or doesn't answer. */
const bhashini: Service = async (lang, texts) => {
  const key = process.env.BHASHINI_API_KEY?.trim();
  if (!key || !texts.length) return null;
  const res = await fetch(BHASHINI_URL(), {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: key },
    body: JSON.stringify({
      pipelineTasks: [{ taskType: "translation", config: { language: { sourceLanguage: "en", targetLanguage: lang }, serviceId: BHASHINI_SERVICE() } }],
      inputData: { input: texts.map((source) => ({ source })) }
    }),
    signal: AbortSignal.timeout(12_000)
  }).catch(() => null);
  if (!res?.ok) return null;
  const data = (await res.json().catch(() => null)) as { pipelineResponse?: { output?: { source?: string; target?: string }[] }[] } | null;
  const out = data?.pipelineResponse?.[0]?.output;
  if (!Array.isArray(out)) return null;
  return texts.map((t, i) => clean(t, out[i]?.target));
};

/**
 * Google Cloud Translation (v2, the basic edition): up to 128 phrases a request. The key goes in a
 * header, never in the address, so it stays out of logs. Restrict the key to this API in Google Cloud.
 */
const google: Service = async (lang, texts) => {
  const key = process.env.GOOGLE_CLOUD_TRANSLATION_API_KEY?.trim();
  if (!key || !texts.length) return null;
  const res = await fetch("https://translation.googleapis.com/language/translate/v2", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ q: texts, source: "en", target: lang, format: "text" }),
    signal: AbortSignal.timeout(15_000)
  }).catch(() => null);
  if (!res?.ok) return null;
  const data = (await res.json().catch(() => null)) as { data?: { translations?: { translatedText?: string }[] } } | null;
  const out = data?.data?.translations;
  if (!Array.isArray(out)) return null;
  return texts.map((t, i) => clean(t, out[i]?.translatedText));
};

/** Digits in Indian scripts (०-९, ௦-௯ and the rest, each block's zero at …6) as 0-9, the way the apps show numbers. */
const asciiDigits = (s: string) => s.replace(/[\u0966-\u096f\u09e6-\u09ef\u0ae6-\u0aef\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f]/g, (d) => String((d.codePointAt(0) ?? 6) % 16 - 6));

/** A translation worth keeping: not empty, not the English back, and its numbers (₹185, #142) intact. */
function clean(source: string, target: string | undefined): string | null {
  const t = asciiDigits(target?.trim() ?? "");
  if (!t || t === source) return null;
  const numbers = (s: string) => (s.match(/[0-9]+/g) ?? []).sort().join();
  if (numbers(t) !== numbers(source)) return null;
  return t.slice(0, 400);
}

const services = (): Service[] => [...(process.env.BHASHINI_API_KEY?.trim() ? [bhashini] : []), ...(process.env.GOOGLE_CLOUD_TRANSLATION_API_KEY?.trim() ? [google] : [])];
export const machineReady = () => services().length > 0;

// Each server's spend for the day, in characters sent.
let spentDay = "";
let spent = 0;
const dailyCap = () => Math.max(0, Number(process.env.TRANSLATE_MAX_CHARS_DAY) || 300_000);
function budget(chars: number) {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== spentDay) {
    spentDay = day;
    spent = 0;
  }
  if (spent + chars > dailyCap()) return false;
  spent += chars;
  return true;
}

/** Translates phrases with the first service that answers, and keeps every one it gets. */
async function machine(lang: Lang, texts: string[], known: Record<string, string>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!texts.length || !budget(texts.reduce((n, t) => n + t.length, 0))) return out;
  for (const service of services()) {
    const made = await service(lang, texts);
    if (!made) continue;
    const rows = texts.map((t, i) => [t, made[i]] as const).filter((r): r is readonly [string, string] => Boolean(r[1]));
    for (const [t, target] of rows) {
      out[t] = target;
      known[t] = target;
    }
    if (rows.length) {
      await query(
        "INSERT INTO vm.translation (lang, source, target) SELECT $1, s, t FROM unnest($2::text[], $3::text[]) AS x(s, t) ON CONFLICT (lang, source) DO NOTHING",
        [lang, rows.map((r) => r[0]), rows.map((r) => r[1])]
      ).catch(() => undefined);
    }
    return out;
  }
  return out;
}

/** Translations for phrases a screen is showing; new ones are made once and kept for everyone. */
export async function translate(langRaw: string, texts: string[]): Promise<Record<string, string>> {
  if (!isLang(langRaw) || langRaw === "en") return {};
  const lang = langRaw;
  const own = hand(lang);
  const wanted = [...new Set(texts.map((t) => String(t).replace(/\s+/g, " ").trim()))].filter((t) => translatable(t) && !own.has(t)).slice(0, 60);
  const cache = await kept(lang);
  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const t of wanted) {
    if (cache.words[t]) out[t] = cache.words[t];
    else missing.push(t);
  }
  // Paid services only while the cache answers, so a phrase is never paid for twice.
  if (missing.length && cache.ok && machineReady()) Object.assign(out, await machine(lang, missing, cache.words));
  return out;
}

/**
 * Translates the catalog phrases each language is still missing, a batch at a time, until the time
 * runs out (the daily job, so every screen is ready before anyone asks). Returns what is left.
 */
export async function fillCatalog({ deadlineMs = 40_000, batch = 100 } = {}): Promise<{ made: number; left: number }> {
  if (!machineReady()) return { made: 0, left: 0 };
  const until = Date.now() + deadlineMs;
  let made = 0;
  let left = 0;
  for (const lang of Object.keys(COLUMN) as Exclude<Lang, "en">[]) {
    const cache = await kept(lang);
    if (!cache.ok) return { made, left: -1 };
    const own = hand(lang);
    const todo = (catalog as string[]).filter((t) => !own.has(t) && !cache.words[t]);
    for (let i = 0; i < todo.length; i += batch) {
      if (Date.now() > until) {
        left += todo.length - i;
        break;
      }
      const got = await machine(lang, todo.slice(i, i + batch), cache.words);
      const n = Object.keys(got).length;
      made += n;
      // A service that stops answering (or the day's budget) ends this run; the next one carries on.
      if (!n) {
        left += todo.length - i;
        break;
      }
    }
  }
  return { made, left };
}
