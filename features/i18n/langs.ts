/** The languages the apps switch to live. Dictionary rows (features/i18n/dict) follow this order after English. */
export const LANGS = [
  { code: "en", name: "English", english: "English" },
  { code: "hi", name: "हिन्दी", english: "Hindi" },
  { code: "te", name: "తెలుగు", english: "Telugu" },
  { code: "ta", name: "தமிழ்", english: "Tamil" },
  { code: "kn", name: "ಕನ್ನಡ", english: "Kannada" },
  { code: "ml", name: "മലയാളം", english: "Malayalam" },
  { code: "mr", name: "मराठी", english: "Marathi" },
  { code: "bn", name: "বাংলা", english: "Bengali" },
  { code: "gu", name: "ગુજરાતી", english: "Gujarati" }
] as const;

export type Lang = (typeof LANGS)[number]["code"];
export const LANG_CODES = LANGS.map((l) => l.code) as Lang[];
/** Dictionary column for each language (English is the key). */
export const COLUMN: Record<Exclude<Lang, "en">, number> = { hi: 0, te: 1, ta: 2, kn: 3, ml: 4, mr: 5, bn: 6, gu: 7 };
export const isLang = (v: unknown): v is Lang => typeof v === "string" && (LANG_CODES as string[]).includes(v);
export const langName = (code: Lang) => LANGS.find((l) => l.code === code)?.name ?? code;
