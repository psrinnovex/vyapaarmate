import { resolveMapLink } from "@/server/geo/maplink";
import { HttpError, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";

/**
 * GET ?link=…: the pin a short Google Maps link (maps.app.goo.gl) opens to. The device reads links
 * that already hold numbers itself; only short and name-only links come here. A link always opens
 * the same place, so the CDN keeps the answer for a day.
 */
export const GET = route(async (request: Request) => {
  const link = (new URL(request.url).searchParams.get("link") ?? "").slice(0, 2000);
  if (link.length < 8) throw new HttpError(400, "Paste a Google Maps link");
  limit(request, "geo.pin", 0.2, 5);
  const pin = await resolveMapLink(link);
  if (!pin) throw new HttpError(422, "That link didn't open a place in India. In Google Maps, long-press the shop, share again, or paste the numbers");
  return json({ pin }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
});
