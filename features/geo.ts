/**
 * Where shops reach (docs/reach.md). Each business has a pin and a reach of up to 15 km; customers
 * discover only the businesses whose reach covers where they are. A shop's own link and QR still
 * open anywhere: those are the shop's own customers.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/** The platform's limit: no business is shown farther than this. */
export const MAX_REACH_KM = 15;
export const DEFAULT_REACH_KM = 10;
export const REACH_CHOICES = [3, 5, 10, 15] as const;

/** Inside India (with a margin), so a mistyped or swapped pin is refused. */
export function inIndia(p: LatLng) {
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat >= 6 && p.lat <= 37.6 && p.lng >= 68 && p.lng <= 97.5;
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng) {
  const r = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A shop's reach in km: its own choice, never more than the platform's limit. */
export function reachOf(shop: { reachKm?: number | null }) {
  const km = Number(shop.reachKm ?? DEFAULT_REACH_KM);
  return Math.max(1, Math.min(MAX_REACH_KM, Number.isFinite(km) ? km : DEFAULT_REACH_KM));
}

/**
 * Whether a customer at `here` is within the shop's reach (shops without a pin reach nobody).
 * The server only knows a rounded place, so it adds ROUNDING_KM and the device, which knows the
 * exact place, decides.
 */
export function withinReach(shop: { geo?: LatLng | null; reachKm?: number | null }, here: LatLng | null, slackKm = 0) {
  if (!here || !shop.geo || !inIndia(shop.geo)) return false;
  return distanceKm(shop.geo, here) <= reachOf(shop) + slackKm;
}

/** The most a place moves when rounded by roundNear (half of 0.01 degree each way). */
export const ROUNDING_KM = 0.8;

/** A shop owner may fine-tune the pin; moving farther than this from the checked pin needs the team. */
export const OWNER_MOVE_KM = 3;

/**
 * A customer's place rounded to about 1 km (two decimals). Enough to find shops within 15 km, not
 * enough to find a home; and every customer in the same square shares one cached answer.
 */
export function roundNear(p: LatLng): LatLng {
  return { lat: Math.round(p.lat * 100) / 100, lng: Math.round(p.lng * 100) / 100 };
}

/** "2.4 km" or "800 m". */
export function kmText(km: number) {
  return km < 1 ? `${Math.max(100, Math.round(km * 10) * 100)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/**
 * A pin from what an owner pastes: "16.4995, 80.6564", or a Google Maps link (…/@16.49,80.65,17z,
 * ?q=16.49,80.65, ll=, /search/16.49,+80.65, or the !3d…!4d… form). Null when it holds no place in
 * India. A short link (maps.app.goo.gl) holds no numbers: the server follows it (resolveMapLink).
 */
export function parsePin(text: string): LatLng | null {
  let t = String(text ?? "");
  try {
    t = decodeURIComponent(t);
  } catch {
    // A stray "%" is not a link to decode; read the text as it is.
  }
  t = t.trim();
  const tries = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|query|destination|center)=(?:loc:)?(-?\d{1,2}\.\d+),[\s+]*(-?\d{1,3}\.\d+)/,
    /\/maps\/(?:search|place|dir)\/(-?\d{1,2}\.\d+),[\s+]*(-?\d{1,3}\.\d+)/,
    /^\s*(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)\s*$/
  ];
  for (const pattern of tries) {
    const m = t.match(pattern);
    if (!m) continue;
    const p = { lat: Number(m[1]), lng: Number(m[2]) };
    if (inIndia(p)) return { lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 };
  }
  return null;
}

/** Google hosts a Maps link may come from or pass through on its way to the place. */
const MAP_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "maps.google.com", "maps.google.co.in", "google.com", "www.google.com", "google.co.in", "www.google.co.in"]);

/**
 * The Google Maps link in what an owner pastes (the Maps app shares "Name, address https://…"), or
 * null when there is none. goo.gl counts only for its /maps/ links.
 */
export function mapLinkOf(text: string): URL | null {
  const found = String(text ?? "").match(/https?:\/\/[^\s<>"']+/);
  if (!found) return null;
  let url: URL;
  try {
    url = new URL(found[0]);
  } catch {
    return null;
  }
  if (!MAP_HOSTS.has(url.hostname)) return null;
  if (url.hostname === "goo.gl" && !url.pathname.startsWith("/maps/")) return null;
  if (url.hostname.includes("google.") && !(url.hostname.startsWith("maps.") || url.pathname.startsWith("/maps"))) return null;
  return url;
}

/**
 * Asks the server for the pin a short Maps link opens to (GET /api/v2/geo/pin). `base` is the API
 * origin on the phone app and empty on the web. Throws an Error whose message the owner can read.
 */
export async function pinFromLink(link: string, base = ""): Promise<LatLng> {
  const url = mapLinkOf(link);
  if (!url) throw new Error("Paste a Google Maps link to the shop, or numbers like 16.4995, 80.6564");
  let response: Response;
  try {
    response = await fetch(`${base}/api/v2/geo/pin?link=${encodeURIComponent(url.href)}`);
  } catch {
    throw new Error("Couldn't open the link. Check your connection and try again");
  }
  const data = (await response.json().catch(() => ({}))) as { pin?: LatLng; error?: string };
  const pin = data.pin ? { lat: Number(data.pin.lat), lng: Number(data.pin.lng) } : null;
  if (response.ok && pin && inIndia(pin)) return pin;
  throw new Error(data.error || "That link didn't open a place. Paste the numbers instead");
}

/** Opens the place in any maps app (a plain link, no key). */
export function mapsLink(p: LatLng) {
  return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
}

/** A shop's address with its city, the city left off when the address already names it. */
export function addressLine(address: string, city = "") {
  const a = address.trim();
  const c = city.trim();
  return c && !a.toLowerCase().includes(c.toLowerCase()) ? [a, c].filter(Boolean).join(", ") : a;
}

/** A place on the pin map: a search answer or the street under the pin. */
export interface Place extends LatLng {
  name: string;
  /** Where it is: area, city and state, with the pincode last. */
  detail: string;
  /** The neighbourhood or locality, the town and the pincode, where the map knows them. */
  area?: string;
  city?: string;
  pincode?: string;
}

async function placesApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { signal });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new Error("Search needs the internet, move the map by hand instead");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Search isn't working right now, move the map by hand instead");
  return data;
}

/** Places matching what was typed, nearest to `near` first (GET /api/v2/geo/search). */
export async function findPlaces(q: string, near: LatLng | null, signal?: AbortSignal): Promise<Place[]> {
  const at = near ? `&near=${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : "";
  return (await placesApi<{ places: Place[] }>(`/api/v2/geo/search?q=${encodeURIComponent(q)}${at}`, signal)).places ?? [];
}

/** The street or place under a pin, or null (GET /api/v2/geo/place). */
export async function placeNear(p: LatLng, signal?: AbortSignal): Promise<Place | null> {
  return (await placesApi<{ place: Place | null }>(`/api/v2/geo/place?at=${p.lat.toFixed(4)},${p.lng.toFixed(4)}`, signal)).place ?? null;
}

/** Areas customers can pick when they don't share their location: shop areas and their middle. */
export interface Area extends LatLng {
  label: string;
  shops: number;
}

/** Groups pinned, approved shops by area and city (the server does the same in SQL). */
export function areasOf(shops: { status: string; area: string; city: string; geo?: LatLng | null }[]): Area[] {
  const groups = new Map<string, { label: string; lat: number; lng: number; shops: number }>();
  for (const s of shops) {
    if (s.status !== "APPROVED" || !s.geo || !inIndia(s.geo)) continue;
    const key = `${s.area.trim().toLowerCase()}|${s.city.trim().toLowerCase()}`;
    const g = groups.get(key) ?? { label: [s.area.trim(), s.city.trim()].filter(Boolean).join(", "), lat: 0, lng: 0, shops: 0 };
    g.lat += s.geo.lat;
    g.lng += s.geo.lng;
    g.shops += 1;
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ label: g.label, lat: Math.round((g.lat / g.shops) * 1e4) / 1e4, lng: Math.round((g.lng / g.shops) * 1e4) / 1e4, shops: g.shops }));
}

/** The areas whose name matches what the customer typed, most shops first. */
export function matchAreas(areas: Area[], query: string, limit = 8) {
  const q = query.trim().toLowerCase();
  return areas
    .filter((a) => !q || a.label.toLowerCase().includes(q))
    .sort((a, b) => Number(b.label.toLowerCase().startsWith(q)) - Number(a.label.toLowerCase().startsWith(q)) || b.shops - a.shops || a.label.localeCompare(b.label))
    .slice(0, limit);
}
