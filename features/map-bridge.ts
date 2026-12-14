import { inIndia, type LatLng } from "./geo";

/**
 * The shop pin map inside the phone apps: the app opens the website's map page (/map/pick) in a web
 * view, and the page answers with messages. Shared by the page and both apps, so they agree.
 */
export type MapMessage = { type: "vm-map"; event: "pick"; pin: LatLng } | { type: "vm-map"; event: "cancel" } | { type: "vm-map"; event: "locate" };

export const pickMessage = (pin: LatLng): MapMessage => ({ type: "vm-map", event: "pick", pin: { lat: pin.lat, lng: pin.lng } });

/** A message from the map page, or null for anything else (a pin outside India included). */
export function readMapMessage(data: string): MapMessage | null {
  let m: { type?: unknown; event?: unknown; pin?: { lat?: unknown; lng?: unknown } };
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
  return pickMessage({ lat: Math.round(pin.lat * 1e5) / 1e5, lng: Math.round(pin.lng * 1e5) / 1e5 });
}

/** The map page, opened at the pin, or with no pin at the address typed so far. */
export function mapPageUrl(base: string, pin: LatLng | null | undefined, address = "") {
  const params = new URLSearchParams();
  if (pin && inIndia(pin)) params.set("at", `${pin.lat},${pin.lng}`);
  else if (address.trim()) params.set("q", address.trim().slice(0, 200));
  const query = params.toString();
  return `${base.replace(/\/$/, "")}/map/pick${query ? `?${query}` : ""}`;
}

/** What the app runs in the page once it has read where the phone is (or couldn't). */
export function locatedScript(pin: LatLng | null, error = "") {
  const args = pin ? JSON.stringify({ lat: pin.lat, lng: pin.lng }) : `null, ${JSON.stringify(error)}`;
  return `window.vmMapLocated && window.vmMapLocated(${args}); true;`;
}
