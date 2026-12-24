import { distanceKm, inIndia, type LatLng } from "./geo";

/**
 * Where VyapaarMate is open. It opens one city at a time: customers find shops, and new shops join and
 * are approved, only inside the open cities. Everywhere else both see that we will be there soon and can
 * leave their number (pre-registration). The team opens and closes cities in its console (Settings,
 * Cities); until it changes anything, Bengaluru is the only one. A shop's own link and QR open from
 * anywhere, as always (docs/reach.md).
 */

export interface City extends LatLng {
  id: string;
  name: string;
  /** Another name people know it by, "Bangalore". */
  also: string | null;
  /** How far the city goes from its middle. */
  km: number;
  /** What its PIN codes start with, for people who gave a PIN code and no place on the map. */
  pins: string[];
}

export interface Served {
  /** Open all over India; the cities are kept for when it isn't. */
  everywhere: boolean;
  cities: City[];
}

/** 35 km covers Whitefield, Electronic City, Anekal and the airport, and stops before Hosur in Tamil Nadu. */
const BENGALURU: City = { id: "bengaluru", name: "Bengaluru", also: "Bangalore", lat: 12.9716, lng: 77.5946, km: 35, pins: ["560", "562"] };

export const FIRST_CITIES: Served = { everywhere: false, cities: [BENGALURU] };

/** The open city a place is in, or null. */
export function cityAt(served: Served, place: LatLng | null | undefined): City | null {
  if (!place) return null;
  const covering = served.cities.map((city) => ({ city, km: distanceKm(city, place) })).filter(({ city, km }) => km <= city.km);
  return covering.sort((a, b) => a.km - b.km)[0]?.city ?? null;
}

/** Whether VyapaarMate is open at a place. */
export const openIn = (served: Served, place: LatLng | null | undefined) => served.everywhere || cityAt(served, place) !== null;

/** Whether a PIN code is in an open city. */
export function openInPin(served: Served, pin: string) {
  const digits = pin.replace(/\D/g, "");
  return served.everywhere || served.cities.some((city) => city.pins.some((start) => digits.startsWith(start)));
}

/** "Bengaluru", "Bengaluru and Mysuru", or "India" when it is open all over. */
export function cityWords({ everywhere, cities }: Served) {
  if (everywhere) return "India";
  const names = cities.map((city) => city.name);
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more cities`] : names;
  return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : (shown[0] ?? "");
}

// ---------------------------------------------------------------- what people are told elsewhere

export const SOON_TITLE = "We will be here soon";
/** What the screen says below it. Leaving a number is pre-registration, so the promise is the same. The open cities stand beside it, so the sentence reads right in every language. */
export const SOON_LINE = {
  customer: "VyapaarMate opens one city at a time. Leave your number and we message you when shops near you join.",
  shop: "VyapaarMate opens one city at a time. Put your shop on the list and we message you when we open here, then help you set it up."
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

/** To an owner whose shop is outside, from the server (an app or a page that hasn't caught up). */
export const shopRefusal = (served: Served) => `VyapaarMate takes shops in ${cityWords(served)} for now. Pre-register at vyapaarmate.com/pre-register and we'll tell you when it opens in your area`;
/** To an owner whose shop was approved where we aren't open now. */
export const SHOP_OUTSIDE = "VyapaarMate isn't open in your area yet, so customers nearby can't find your shop there. Your own link, QR and orders work as always.";
/** To the team, on approving one. */
export const approvalRefusal = (name: string) => `${name}'s pin is outside the open cities. Open its city first in Settings, Cities`;

// ---------------------------------------------------------------- the team's changes

export const CITY_KM = { least: 5, most: 60 };
export const CITIES_MOST = 100;

export const cityId = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** "520, 521" as the starts of PIN codes, each once. */
export const pinsOf = (text: string) => [...new Set(text.split(/[\s,]+/).filter(Boolean))];

/** Why a city can't be saved, or null. A city with the same id is the one being changed. */
export function cityProblem(city: City, open: City[]): string | null {
  const name = city.name.trim();
  if (name.length < 2 || !cityId(name)) return "Write the city's name";
  if (name.length > 40 || (city.also ?? "").length > 40) return "Keep the name under 40 letters";
  if (!inIndia(city)) return "Search for the city and choose its place";
  if (!Number.isInteger(city.km) || city.km < CITY_KM.least || city.km > CITY_KM.most) return `Choose a size from ${CITY_KM.least} to ${CITY_KM.most} km`;
  if (city.pins.length > 20 || city.pins.some((pin) => !/^[1-9]\d{1,5}$/.test(pin))) return "Write what the PIN codes start with, like 520, 521";
  const known = (one: City) => [one.name, one.also ?? ""].map(cityId).filter(Boolean);
  const same = open.find((one) => one.id !== city.id && known(one).some((word) => known(city).includes(word)));
  return same ? `${same.name} is already open` : null;
}
