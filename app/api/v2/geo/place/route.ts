import { parsePin } from "@/features/geo";
import { HttpError, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { nearbyPlace } from "@/server/geo/places";

/**
 * GET ?at=lat,lng: the street or place under the shop pin, so the owner and the team can compare it
 * with the address. Read at about 11 m, so the CDN keeps one answer for every pin close by.
 */
export const GET = route(async (request: Request) => {
  const at = parsePin(new URL(request.url).searchParams.get("at") ?? "");
  if (!at) throw new HttpError(400, "Give a place in India as lat,lng");
  limit(request, "geo.place", 2, 10);
  const place = await nearbyPlace(at);
  return json({ place }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
});
