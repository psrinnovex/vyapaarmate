import { HttpError } from "@/server/http";
import { inIndia, type LatLng, type Place } from "@/features/geo";

/**
 * Place search for the pin map: typed addresses and the place under the pin. Answers come from
 * Photon (photon.komoot.io, OpenStreetMap data, no key and no cost) through this server, so the map
 * page talks to one address, every answer is kept for a day, and the provider can change here alone.
 */

export type Get = (url: string, init: RequestInit) => Promise<Response>;

const PHOTON = "https://photon.komoot.io";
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

async function ask(path: string, params: Record<string, string>, get: Get) {
  const url = `${PHOTON}${path}?${new URLSearchParams(params)}`;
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
  return placesFrom(await response.json().catch(() => null));
}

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
