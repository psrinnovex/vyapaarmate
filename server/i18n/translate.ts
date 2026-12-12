import catalog from "@/features/i18n/catalog.json";
import { isLang, type Lang } from "@/features/i18n/langs";
import { query } from "@/server/db";

/**
 * The shared translation cache. Each English UI phrase (features/i18n/catalog.json, and nothing
 * else, so names, notes and numbers never leave the app) is translated once per language and kept
 * in vm.translation for everyone. New phrases are translated by Bhashini, the Government of India's
 * free translation service for Indian languages, when BHASHINI_API_KEY is set; without a key only
 * the words already kept (or added by the team) are served.
 */

const ALLOWED = new Set<string>(catalog as string[]);
const memory = new Map<Lang, { at: number; words: Record<string, string> }>();
const MEMORY_MS = 10 * 60_000;

export const translatable = (text: string) => ALLOWED.has(text);

/** Every kept translation for a language (cached for 10 minutes per server instance). */
export async function allWords(lang: Lang): Promise<Record<string, string>> {
  const hit = memory.get(lang);
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit.words;
  const rows = await query<{ source: string; target: string }>("SELECT source, target FROM vm.translation WHERE lang = $1", [lang]).catch(() => []);
  const words: Record<string, string> = {};
  for (const r of rows) words[r.source] = r.target;
  memory.set(lang, { at: Date.now(), words });
  return words;
}

const BHASHINI_URL = () => process.env.BHASHINI_URL?.trim() || "https://dhruva-api.bhashini.gov.in/services/inference/pipeline";
const BHASHINI_SERVICE = () => process.env.BHASHINI_SERVICE_ID?.trim() || "ai4bharat/indictrans-v2-all-gpu--t4";

/** Bhashini translation for a few phrases; null when it isn't set up or doesn't answer. */
async function bhashini(lang: Lang, texts: string[]): Promise<(string | null)[] | null> {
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
  return texts.map((t, i) => {
    const target = out[i]?.target?.trim();
    return target && target !== t ? target.slice(0, 400) : null;
  });
}

/** Translations for phrases a screen is showing; new ones are made once and kept for everyone. */
export async function translate(langRaw: string, texts: string[]): Promise<Record<string, string>> {
  if (!isLang(langRaw) || langRaw === "en") return {};
  const lang = langRaw;
  const wanted = [...new Set(texts.map((t) => String(t).replace(/\s+/g, " ").trim()))].filter(translatable).slice(0, 60);
  const known = await allWords(lang);
  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const t of wanted) {
    if (known[t]) out[t] = known[t];
    else missing.push(t);
  }
  if (missing.length) {
    const made = await bhashini(lang, missing);
    if (made) {
      const rows = missing.map((t, i) => [t, made[i]] as const).filter(([, target]) => target);
      for (const [t, target] of rows) {
        out[t] = target!;
        known[t] = target!;
        await query("INSERT INTO vm.translation (lang, source, target) VALUES ($1, $2, $3) ON CONFLICT (lang, source) DO NOTHING", [lang, t, target]).catch(() => undefined);
      }
    }
  }
  return out;
}

export const machineReady = () => Boolean(process.env.BHASHINI_API_KEY?.trim());
