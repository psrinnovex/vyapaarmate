import { parsePin } from "@/features/geo";
import { HttpError, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { searchPlaces } from "@/server/geo/places";

/**
 * GET ?q=…&near=lat,lng: places in India matching what the owner typed on the shop pin map, nearest
 * to the map first. The same words near the same place give the same answer, so the CDN keeps it.
 */
export const GET = route(async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  if (q.length < 3) throw new HttpError(400, "Type at least three letters of the place");
  limit(request, "geo.search", 2, 10);
  const places = await searchPlaces(q, parsePin(params.get("near") ?? ""));
  return json({ places }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
});
