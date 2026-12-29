import { distanceKm, inIndia, type LatLng } from "./geo";
import { circleOver, CORNERS, crosses, kmOutside, sqKm, type Shape } from "./shape";

/**
 * Where VyapaarMate is open. It opens one area at a time, like HSR Layout in Bengaluru: customers find
 * shops, and new shops join and are approved, only inside the open areas. Everywhere else both see that
 * we will be there soon and can leave their number (pre-registration), even when a shop of an open area
 * could reach them. An area is its own shape on the map, and the streets just around it count as in it.
 * The team opens and closes areas in its console (Settings, Areas); until it changes anything, all of
 * Bengaluru is open. A shop's own link and QR open from anywhere, as always (docs/reach.md).
 */

export interface OpenArea extends LatLng {
  id: string;
  name: string;
  /** The city or town the area is in. Without one it is a whole city, as every entry was before areas. */
  city?: string | null;
  /** Another name people know a whole city by, "Bangalore". */
  also: string | null;
  /** The area's edge. Without one it is a circle of `km` around its middle, as a whole city is. */
  shape?: Shape;
  /** How far around its edge people and shops count as in it too. */
  near?: number;
  /** How far it goes from its middle. With a shape, the circle that holds all of it, for apps from before shapes. */
  km: number;
  /** Its PIN codes, for people who gave a PIN code and no place on the map. A whole city has what they start with. */
  pins: string[];
}

export interface Served {
  /** Open all over India; the areas are kept for when it isn't. */
  everywhere: boolean;
  /** The open areas. Open pages and installed apps read this name, so it stays `cities`. */
  cities: OpenArea[];
}

/** 35 km covers Whitefield, Electronic City, Anekal and the airport, and stops before Hosur in Tamil Nadu. */
const BENGALURU: OpenArea = { id: "bengaluru", name: "Bengaluru", also: "Bangalore", lat: 12.9716, lng: 77.5946, km: 35, pins: ["560", "562"] };

export const FIRST_AREAS: Served = { everywhere: false, cities: [BENGALURU] };

/** The area with its middle and its size read from its edge. */
export function shaped(area: OpenArea): OpenArea {
  if (!area.shape || area.shape.length < CORNERS.least) return area;
  const over = circleOver(area.shape);
  const round = (n: number) => Math.round(n * 1e4) / 1e4;
  const middle = { lat: round(over.lat), lng: round(over.lng) };
  const far = Math.max(...area.shape.map(([lat, lng]) => distanceKm(middle, { lat, lng })));
  return { ...area, ...middle, km: Math.ceil((far + (area.near ?? 0)) * 10) / 10 };
}

/** Whether a place is in an area or in the streets just around it, `km` being how far it is from the middle. */
function covers(area: OpenArea, place: LatLng, km: number, slackKm: number) {
  if (km > area.km + slackKm) return false;
  return !area.shape || kmOutside(area.shape, place) <= (area.near ?? 0) + slackKm;
}

/** The open area a place is in, or null. `slackKm` is for a place that was rounded on its way here. */
export function areaAt(served: Served, place: LatLng | null | undefined, slackKm = 0): OpenArea | null {
  if (!place) return null;
  const covering = served.cities.map((area) => ({ area, km: distanceKm(area, place) })).filter(({ area, km }) => covers(area, place, km, slackKm));
  return covering.sort((a, b) => a.km - b.km)[0]?.area ?? null;
}

/** Whether VyapaarMate is open at a place. */
export const openIn = (served: Served, place: LatLng | null | undefined, slackKm = 0) => served.everywhere || areaAt(served, place, slackKm) !== null;

/** Whether a PIN code is in an open area. */
export function openInPin(served: Served, pin: string) {
  const digits = pin.replace(/\D/g, "");
  return served.everywhere || served.cities.some((area) => area.pins.some((start) => digits.startsWith(start)));
}

export const areaId = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** An area named like its own town stands for the whole of it. */
const whole = (area: OpenArea) => !area.city || areaId(area.city) === areaId(area.name);
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? ""));

/**
 * "HSR Layout and Koramangala, Bengaluru", "parts of Bengaluru and Vijayawada", "Bengaluru" when all of
 * it is open, or "India". An area inside a city that is open as a whole is not named on its own.
 */
export function areaWords({ everywhere, cities }: Served) {
  if (everywhere) return "India";
  const all = cities.filter(whole);
  const parts = new Map<string, { city: string; names: string[] }>();
  for (const area of cities) {
    if (whole(area) || areaAt({ everywhere, cities: all }, area)) continue;
    const key = areaId(area.city!);
    const known = parts.get(key) ?? { city: area.city!, names: [] };
    parts.set(key, { ...known, names: [...known.names, area.name] });
  }
  const towns = all.map((area) => area.name);
  const some = [...parts.values()];
  if (!towns.length && some.length === 1) {
    const [{ city, names }] = some;
    return names.length > 3 ? `${names[0]}, ${names[1]} and ${names.length - 2} more areas of ${city}` : `${list(names)}, ${city}`;
  }
  const named = [...towns, ...some.map((part) => part.city)];
  if (named.length > 3) return `${some.length ? "parts of " : ""}${named[0]}, ${named[1]} and ${named.length - 2} more cities`;
  return list([...towns, ...(some.length ? [`parts of ${list(some.map((part) => part.city))}`] : [])]);
}

/** The same words standing alone, after "Open now". */
export const areaLabel = (served: Served) => areaWords(served).replace(/^p/, "P");

/** "HSR Layout, Bengaluru", or "All of Bengaluru", for the team. */
export const areaTitle = (area: OpenArea) => (area.city ? (whole(area) ? area.name : `${area.name}, ${area.city}`) : `All of ${area.name}`);

/** "6.4 sq km and 500 m around it", or "35 km around its middle" for a circle, for the team. */
export function areaSize(area: OpenArea) {
  if (!area.shape) return `${area.km} km around its middle`;
  const ground = sqKm(area.shape);
  return `${ground < 10 ? ground.toFixed(1) : Math.round(ground)} sq km${area.near ? ` and ${kmWords(area.near)} around it` : ""}`;
}
export const kmWords = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`);

// ---------------------------------------------------------------- what people are told elsewhere

export const SOON_TITLE = "We will be here soon";
/** What the screen says below it. Leaving a number is pre-registration, so the promise is the same. The open areas stand beside it, so the sentence reads right in every language. */
export const SOON_LINE = {
  customer: "VyapaarMate opens one area at a time. Leave your number and we message you when shops near you join.",
  shop: "VyapaarMate opens one area at a time. Put your shop on the list and we message you when we open here, then help you set it up."
};
/** The shops on the street of that screen, their shutters down and one of them about to go up. */
export const SOON_SHOPS = [
  { kind: "tiffin", name: "Tiffins" },
  { kind: "kirana", name: "Kirana" },
  { kind: "bakery", name: "Bakery" },
  { kind: "salon", name: "Salon" },
  { kind: "clinic", name: "Clinic" }
] as const;
export const SOON_STREET = "sankranti";

/** Where we are open but no shop's reach covers the customer yet, and before they say where they are. */
export const QUIET = {
  none: { title: "No shops near you yet", line: "VyapaarMate is open here and shops are joining. Choose another area, or open a shop from its own link or QR." },
  where: { title: "Where are you?", line: "Choose your area, or allow location, to see the shops near you. Your location stays on this phone." }
};

/** To an owner whose shop is outside, from the server (an app or a page that hasn't caught up). */
export const shopRefusal = (served: Served) => `VyapaarMate takes shops in ${areaWords(served)} for now. Pre-register at vyapaarmate.com/pre-register and we'll tell you when it opens in your area`;
/** To an owner whose shop was approved where we aren't open now. */
export const SHOP_OUTSIDE = "VyapaarMate isn't open in your area yet, so customers nearby can't find your shop there. Your own link, QR and orders work as always.";
/** To the team, on approving one. */
export const approvalRefusal = (name: string) => `${name}'s pin is outside the open areas. Open its area first in Settings, Areas`;

// ---------------------------------------------------------------- the team's changes

/** The farthest an area goes from its middle, in kilometres. A whole city that was opened before areas may be larger. */
export const AREA_KM = { most: 15, city: 60 };
/** The least ground an area covers, a market or a campus, in square kilometres. */
const AREA_LEAST = 0.05;
/** The streets around an area that count as in it, in kilometres. */
export const NEAR_KM = { usual: 0.5, step: 0.25, most: 3 };
export const AREAS_MOST = 200;

/** "560102, 560034" as PIN codes, each once. */
export const pinsOf = (text: string) => [...new Set(text.split(/[\s,]+/).filter(Boolean))];

/** What an area is known by, to find the same one twice. */
const known = (area: OpenArea) => (area.city ? [`${area.name} ${area.city}`] : [area.name, area.also ?? ""]).map(areaId).filter(Boolean);

/** Why an area can't be saved, or null. One with the same id is the one being changed. */
export function areaProblem(area: OpenArea, open: OpenArea[]): string | null {
  const name = area.name.trim();
  const city = (area.city ?? "").trim();
  // Only a city that is already open as a whole may stay one.
  const all = !city && open.some((one) => one.id === area.id && !one.city);
  if (name.length < 2 || !areaId(name)) return "Write the area's name";
  if (!all && (city.length < 2 || !areaId(city))) return "Write the city or town it is in";
  if ([name, city, area.also ?? ""].some((word) => word.length > 40)) return "Keep each name under 40 letters";
  if (!inIndia(area)) return "Search for the area and choose its place";
  const { shape, near = 0 } = area;
  if (shape || !all) {
    if (!shape || shape.length < CORNERS.least) return "Mark the area's edge on the map, at least three corners";
    if (shape.length > CORNERS.most) return `At most ${CORNERS.most} corners. Tap a corner to take it away`;
    if (!shape.every(([lat, lng]) => inIndia({ lat, lng }))) return "Keep every corner in India";
    if (crosses(shape)) return "The area's edge crosses itself. Move a corner until it doesn't";
    if (sqKm(shape) < AREA_LEAST) return "Mark a larger area";
    const most = all ? AREA_KM.city : AREA_KM.most;
    if (circleOver(shape).km > most) return `Mark a smaller area, at most ${most} km from its middle to its edge`;
    if (!Number.isInteger(near / NEAR_KM.step) || near < 0 || near > NEAR_KM.most) return `Choose up to ${NEAR_KM.most} km around the area`;
  }
  // The waiting list and the founding places know an area by its PIN codes.
  if (!all && !area.pins.length) return "Write the area's PIN codes, like 560102";
  if (area.pins.length > 20) return "At most 20 PIN codes";
  if (area.pins.some((pin) => !(all ? /^[1-9]\d{1,5}$/ : /^[1-9]\d{5}$/).test(pin))) return all ? "Write what the PIN codes start with, like 560, 562" : "Write whole PIN codes, like 560102, 560034";
  const same = open.find((one) => one.id !== area.id && known(one).some((word) => known(area).includes(word)));
  return same ? `${areaTitle(same)} is already open` : null;
}
