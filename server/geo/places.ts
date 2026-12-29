import { HttpError } from "@/server/http";
import { AREA_KM } from "@/features/areas";
import { inIndia, type LatLng, type Place } from "@/features/geo";
import { circleOver, crosses, kmOutside, simpler, sqKm, type Shape } from "@/features/shape";

/**
 * Place search for the pin map: typed addresses and the place under the pin. Answers come from
 * Photon (photon.komoot.io, OpenStreetMap data, no key and no cost) through this server, so the map
 * page talks to one address, every answer is kept for a day, and the provider can change here alone.
 * An area's edge comes from Nominatim (the same map data): only the team asks, when it opens an area,
 * which keeps within its limit of one question a second.
 */

export type Get = (url: string, init: RequestInit) => Promise<Response>;

const PHOTON = "https://photon.komoot.io";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
/** India with a margin, as minLon,minLat,maxLon,maxLat (the same box as inIndia). */
const INDIA_BOX = "68,6,97.5,37.6";
const DAY = 24 * 60 * 60 * 1000;
const KEEP = 1000;

const kept = new Map<string, { at: number; value: unknown }>();

/** Answers kept for a day in this instance; the CDN keeps them too, by address. */
async function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < DAY) return hit.value as T;
  const value = await load();
  if (kept.size >= KEEP) kept.delete(kept.keys().next().value as string);
  kept.set(key, { at: Date.now(), value });
  return value;
}

async function read(address: string, params: Record<string, string>, get: Get): Promise<unknown> {
  const url = `${address}?${new URLSearchParams(params)}`;
  let response: Response;
  try {
    response = await get(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { accept: "application/json", "user-agent": "VyapaarMate/1.0 (shop pin map)" }
    });
  } catch {
    throw new HttpError(502, "Search isn't working right now, move the map by hand instead");
  }
  if (!response.ok) throw new HttpError(502, "Search isn't working right now, move the map by hand instead");
  return response.json().catch(() => null);
}

const ask = async (path: string, params: Record<string, string>, get: Get) => placesFrom(await read(`${PHOTON}${path}`, params, get));

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Photon's GeoJSON as places in India: a name, and where it is with the pincode last. */
export function placesFrom(data: unknown): Place[] {
  const features = (data as { features?: unknown })?.features;
  if (!Array.isArray(features)) return [];
  const places: Place[] = [];
  const seen = new Set<string>();
  for (const feature of features) {
    const [lng, lat] = ((feature as { geometry?: { coordinates?: unknown[] } })?.geometry?.coordinates ?? []).map(Number);
    const p = (feature as { properties?: Record<string, unknown> })?.properties ?? {};
    const at = { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
    if (!inIndia(at) || (text(p.countrycode) && text(p.countrycode).toUpperCase() !== "IN")) continue;
    const street = text(p.street);
    const house = text(p.housenumber);
    const name = text(p.name) || (house && street ? `${house} ${street}` : street) || text(p.locality) || text(p.district) || text(p.city);
    if (!name) continue;
    const parts: string[] = [];
    for (const part of [street, text(p.locality), text(p.district), text(p.city), text(p.state)]) {
      if (part && !name.includes(part) && !parts.includes(part)) parts.push(part);
    }
    const postcode = text(p.postcode);
    const detail = [parts.slice(0, 4).join(", "), postcode].filter(Boolean).join(" ");
    const key = `${name}|${at.lat}|${at.lng}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const area = text(p.locality) || text(p.district);
    const city = text(p.city);
    const pincode = /^[1-9]\d{5}$/.test(postcode) ? postcode : "";
    places.push({ ...at, name, detail, ...(area ? { area } : {}), ...(city ? { city } : {}), ...(pincode ? { pincode } : {}) });
  }
  return places;
}

/** Places matching what the owner typed, nearest to the map first. */
export async function searchPlaces(q: string, near: LatLng | null, get: Get = fetch): Promise<Place[]> {
  const query = q.trim().replace(/\s+/g, " ").slice(0, 120);
  const bias = near && inIndia(near) ? { lat: (Math.round(near.lat * 100) / 100).toString(), lon: (Math.round(near.lng * 100) / 100).toString() } : null;
  const key = `s|${query.toLowerCase()}|${bias ? `${bias.lat},${bias.lon}` : ""}`;
  return remember(key, () => ask("/api/", { q: query, limit: "6", lang: "en", bbox: INDIA_BOX, ...(bias ?? {}) }, get));
}

/**
 * The street or place under the pin, read at about 11 m (four decimals), so the owner can compare it
 * with the address they typed. Null where the map knows nothing there.
 */
export async function nearbyPlace(at: LatLng, get: Get = fetch): Promise<Place | null> {
  const lat = (Math.round(at.lat * 1e4) / 1e4).toString();
  const lon = (Math.round(at.lng * 1e4) / 1e4).toString();
  const [place] = await remember(`r|${lat},${lon}`, () => ask("/reverse", { lat, lon, limit: "1", lang: "en" }, get));
  return place ?? null;
}

type Found = { category?: unknown; geojson?: { type?: string; coordinates?: unknown } };

/** The edge of one answer, its largest piece, as an area can keep it; null for a point, a street or a building. */
function edgeOf({ category, geojson }: Found): Shape | null {
  if (!["boundary", "place", "landuse"].includes(text(category))) return null;
  const pieces = geojson?.type === "Polygon" ? [geojson.coordinates] : geojson?.type === "MultiPolygon" ? geojson.coordinates : [];
  if (!Array.isArray(pieces)) return null;
  const edges = pieces.flatMap((rings): Shape[] => {
    const ring = Array.isArray(rings) && Array.isArray(rings[0]) ? (rings[0] as unknown[][]) : [];
    const edge = ring.map(([lng, lat]): [number, number] => [Math.round(Number(lat) * 1e4) / 1e4, Math.round(Number(lng) * 1e4) / 1e4]);
    return edge.length > 3 && edge.every(([lat, lng]) => inIndia({ lat, lng })) ? [edge] : [];
  });
  const [largest] = edges.sort((a, b) => sqKm(b) - sqKm(a));
  const edge = largest && simpler(largest);
  return edge && edge.length >= 3 && !crosses(edge) && circleOver(edge).km <= AREA_KM.most ? edge : null;
}

/** The edge of the area by this name around a place, where the map has one. The team can move its corners. */
export async function edgeFor(name: string, city: string, at: LatLng, get: Get = fetch): Promise<Shape | null> {
  const q = [...new Set([name.trim(), city.trim()])].filter(Boolean).join(", ").slice(0, 120);
  const found = await remember(`e|${q.toLowerCase()}`, () => read(NOMINATIM, { q, format: "jsonv2", polygon_geojson: "1", polygon_threshold: "0.0001", countrycodes: "in", limit: "10", "accept-language": "en" }, get));
  const edges = (Array.isArray(found) ? (found as Found[]) : []).map(edgeOf).filter((edge) => edge !== null);
  // The same name can be elsewhere in the city too: the one that holds the place, or stands beside it.
  return edges.find((edge) => kmOutside(edge, at) === 0) ?? edges.find((edge) => kmOutside(edge, at) <= 1) ?? null;
}
