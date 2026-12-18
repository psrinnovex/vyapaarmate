import { inIndia, type LatLng, type Place } from "./geo";

/**
 * The pin map inside the phone apps: the app opens the website's map page (/map/pick) in a web view,
 * and the page answers with messages. Shared by the page and both apps, so they agree.
 *
 * The map is for one of two things: the shop's door (the Business app, `shop`) or where a customer
 * wants shops near (the customer app, `here`). It answers with the pin and the place under it.
 */
export type MapPurpose = "shop" | "here";

/** The place under the pin as the page sends it: what the map knows there, as short text. */
export type MapPlace = Pick<Place, "name" | "detail" | "area" | "city" | "pincode">;

export type MapMessage = { type: "vm-map"; event: "pick"; pin: LatLng; place?: MapPlace } | { type: "vm-map"; event: "cancel" } | { type: "vm-map"; event: "locate" };

export const pickMessage = (pin: LatLng, place?: MapPlace | null): MapMessage => ({
  type: "vm-map",
  event: "pick",
  pin: { lat: pin.lat, lng: pin.lng },
  ...(place ? { place: { name: place.name, detail: place.detail, ...(place.area ? { area: place.area } : {}), ...(place.city ? { city: place.city } : {}), ...(place.pincode ? { pincode: place.pincode } : {}) } } : {})
});

const short = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 200) : "");

/** The place in a message, kept to short plain text; none without a name. */
function readPlace(raw: unknown): MapPlace | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const name = short(r.name);
  if (!name) return undefined;
  const area = short(r.area);
  const city = short(r.city);
  const pincode = short(r.pincode);
  return { name, detail: short(r.detail), ...(area ? { area } : {}), ...(city ? { city } : {}), ...(/^[1-9]\d{5}$/.test(pincode) ? { pincode } : {}) };
}

/** A message from the map page, or null for anything else (a pin outside India included). */
export function readMapMessage(data: string): MapMessage | null {
  let m: { type?: unknown; event?: unknown; pin?: { lat?: unknown; lng?: unknown }; place?: unknown };
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!m || m.type !== "vm-map") return null;
  if (m.event === "cancel" || m.event === "locate") return { type: "vm-map", event: m.event };
  if (m.event !== "pick") return null;
  const pin = { lat: Number(m.pin?.lat), lng: Number(m.pin?.lng) };
  if (!inIndia(pin)) return null;
  return pickMessage({ lat: Math.round(pin.lat * 1e5) / 1e5, lng: Math.round(pin.lng * 1e5) / 1e5 }, readPlace(m.place));
}

/** The map page, opened at the pin, or with no pin at the address typed so far. */
export function mapPageUrl(base: string, pin: LatLng | null | undefined, address = "", purpose: MapPurpose = "shop") {
  const params = new URLSearchParams();
  if (pin && inIndia(pin)) params.set("at", `${pin.lat},${pin.lng}`);
  else if (address.trim()) params.set("q", address.trim().slice(0, 200));
  if (purpose === "here") params.set("for", "here");
  const query = params.toString();
  return `${base.replace(/\/$/, "")}/map/pick${query ? `?${query}` : ""}`;
}

/** What the app runs in the page once it has read where the phone is (or couldn't). */
export function locatedScript(pin: LatLng | null, error = "") {
  const args = pin ? JSON.stringify({ lat: pin.lat, lng: pin.lng }) : `null, ${JSON.stringify(error)}`;
  return `window.vmMapLocated && window.vmMapLocated(${args}); true;`;
}

/** Parts in order, each once (a town named like its area shows once). */
function join(parts: (string | undefined)[]) {
  const out: string[] = [];
  for (const part of parts) {
    const p = part?.trim();
    if (p && !out.some((o) => o.toLowerCase() === p.toLowerCase())) out.push(p);
  }
  return out.join(", ");
}

/** The area a customer sees on Home: the area and town under the pin, else the place's name. */
export function areaName(place: MapPlace | null | undefined) {
  if (!place) return "";
  return join([place.area, place.city]) || place.name;
}

/** A shop address from the map: the street or place, the area and the town. */
export function addressOf(place: MapPlace | null | undefined) {
  if (!place) return "";
  return join([place.name, place.area, place.city]);
}
