import { CITIES_MOST, cityId, cityProblem, cityWords, FIRST_CITIES, openIn, type City, type Served } from "@/features/cities";
import type { LatLng } from "@/features/geo";
import { platformFacts } from "@/features/platform";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import type { Grant } from "@/server/sync/visibility";
import { bad, changeSaved } from "./platform";

/** Where VyapaarMate is open (features/cities.ts), as the team changes it in Settings, Cities. */

const change = (grant: Grant, next: (now: Served) => { next: Served; did: string }) => changeSaved<Served>(grant, "cities", FIRST_CITIES, next);
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/** Opens a city, or changes one that is open (the same id). */
export async function openCity(grant: Grant, input: City) {
  await change(grant, (now) => {
    const known = now.cities.find((one) => one.id === input.id);
    const name = oneLine(input.name);
    const city: City = {
      id: known ? known.id : cityId(name),
      name,
      also: oneLine(input.also ?? "") || null,
      lat: Math.round(input.lat * 1e4) / 1e4,
      lng: Math.round(input.lng * 1e4) / 1e4,
      km: input.km,
      pins: [...new Set(input.pins)]
    };
    // A new city must not land on an open one's id; cityProblem lets a city be saved over itself.
    const problem = cityProblem(city, now.cities) ?? (!known && now.cities.some((one) => one.id === city.id) ? `${name} is already open` : null);
    if (problem) throw bad(problem);
    if (!known && now.cities.length >= CITIES_MOST) throw bad(`At most ${CITIES_MOST} cities can be open. Open VyapaarMate all over India instead`);
    return {
      next: { ...now, cities: known ? now.cities.map((one) => (one === known ? city : one)) : [...now.cities, city] },
      did: `${known ? "Changed the city" : "Opened"} ${city.name}: ${city.km} km around its centre${city.pins.length ? `, PIN codes from ${city.pins.join(", ")}` : ""}`
    };
  });
}

export async function closeCity(grant: Grant, id: string) {
  await change(grant, (now) => {
    const city = now.cities.find((one) => one.id === id);
    if (!city) throw new HttpError(404, "That city is no longer open");
    if (now.cities.length === 1) throw bad("Keep one city open. To stop new businesses everywhere, switch off registrations instead");
    return { next: { ...now, cities: now.cities.filter((one) => one !== city) }, did: `Closed ${city.name}` };
  });
}

/** All of India at once, or back to the cities on the list. */
export const openEverywhere = (grant: Grant, everywhere: boolean) =>
  change(grant, (now) => ({ next: { ...now, everywhere }, did: everywhere ? "Opened all over India" : `Open in ${cityWords({ ...now, everywhere: false })} only` }));

/** Approved shops in each open city, and the ones outside: those keep their link and QR but customers nearby don't find them. */
export async function shopsByCity(served = platformFacts().served) {
  const rows = await query<{ slug: string; name: string; city: string; geo: LatLng | null }>(
    `SELECT data->>'slug' AS slug, data->>'name' AS name, data->>'city' AS city, data->'geo' AS geo
       FROM vm.row WHERE tbl = 'shops' AND data->>'status' = 'APPROVED' ORDER BY data->>'name'`
  );
  const pins = rows.map((row) => row.geo).filter((geo): geo is LatLng => Boolean(geo));
  return {
    inside: Object.fromEntries(served.cities.map((city) => [city.id, pins.filter((pin) => openIn({ everywhere: false, cities: [city] }, pin)).length])) as Record<string, number>,
    outside: rows.filter((row) => row.geo && !openIn({ ...served, everywhere: false }, row.geo)).map(({ slug, name, city }) => ({ slug, name, city }))
  };
}
