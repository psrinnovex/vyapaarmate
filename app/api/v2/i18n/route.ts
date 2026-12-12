import { z } from "zod";
import { isLang } from "@/features/i18n/langs";
import { allWords, machineReady, translate } from "@/server/i18n/translate";
import { HttpError, body, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";

/**
 * GET ?lang=te: every kept translation for a language, in one response the CDN caches for an hour,
 * so switching language costs the server almost nothing however many people do it.
 */
export const GET = route(async (request: Request) => {
  const lang = new URL(request.url).searchParams.get("lang");
  if (!isLang(lang) || lang === "en") throw new HttpError(400, "Ask for one of the Indian languages.");
  const response = json({ lang, words: await allWords(lang), machine: machineReady() });
  response.headers.set("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
  return response;
});

/** POST {lang, texts}: phrases a screen shows that aren't kept yet; translated once for everyone. */
export const POST = route(async (request: Request) => {
  limit(request, "i18n.translate", 0.5, 10);
  const input = await body(request, z.object({ lang: z.string().max(5), texts: z.array(z.string().max(160)).max(60) }).strict());
  return json({ lang: input.lang, words: await translate(input.lang, input.texts) });
});
