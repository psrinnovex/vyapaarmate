import { areaId, areaProblem, AREAS_MOST, areaSize, areaTitle, areaWords, FIRST_AREAS, openIn, shaped, type OpenArea, type Served } from "@/features/areas";
import type { LatLng } from "@/features/geo";
import { platformFacts } from "@/features/platform";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import type { Grant } from "@/server/sync/visibility";
import { bad, changeSaved } from "./platform";

/** Where VyapaarMate is open (features/areas.ts), as the team changes it in Settings, Areas. */

const change = (grant: Grant, next: (now: Served) => { next: Served; did: string }) => changeSaved<Served>(grant, "cities", FIRST_AREAS, next);
/** About 10 m, which is as exact as an area's edge needs to be. */
const ten = (n: number) => Math.round(n * 1e4) / 1e4;
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/** Opens an area, or changes one that is open (the same id). */
export async function openArea(grant: Grant, input: OpenArea) {
  await change(grant, (now) => {
    const known = now.cities.find((one) => one.id === input.id);
    const name = oneLine(input.name);
    const city = oneLine(input.city ?? "");
    const area = shaped({
      id: known ? known.id : areaId(`${name} ${city}`),
      name,
      ...(city ? { city } : {}),
      also: oneLine(input.also ?? "") || null,
      lat: ten(input.lat),
      lng: ten(input.lng),
      // A circle is only ever a whole city as it was opened, so its size stays.
      km: known?.km ?? input.km,
      ...(input.shape ? { shape: input.shape.map(([lat, lng]): [number, number] => [ten(lat), ten(lng)]), near: input.near ?? 0 } : {}),
      pins: [...new Set(input.pins)]
    });
    // A new area must not land on an open one's id; areaProblem lets one be saved over itself.
    const problem = areaProblem(known ? area : { ...area, id: "" }, now.cities);
    if (problem) throw bad(problem);
    if (!known && now.cities.length >= AREAS_MOST) throw bad(`At most ${AREAS_MOST} areas can be open. Open VyapaarMate all over India instead`);
    return {
      next: { ...now, cities: known ? now.cities.map((one) => (one === known ? area : one)) : [...now.cities, area] },
      did: `${known ? "Changed" : "Opened"} ${inSentence(area)}: ${areaSize(area)}${area.pins.length ? `, PIN codes ${city ? "" : "from "}${area.pins.join(", ")}` : ""}`
    };
  });
}

const inSentence = (area: OpenArea) => areaTitle(area).replace(/^All of /, "all of ");

export async function closeArea(grant: Grant, id: string) {
  await change(grant, (now) => {
    const area = now.cities.find((one) => one.id === id);
    if (!area) throw new HttpError(404, "That area is no longer open");
    if (now.cities.length === 1) throw bad("Keep one area open. To stop new businesses everywhere, switch off registrations instead");
    return { next: { ...now, cities: now.cities.filter((one) => one !== area) }, did: `Closed ${inSentence(area)}` };
  });
}

/** All of India at once, or back to the areas on the list. */
export const openEverywhere = (grant: Grant, everywhere: boolean) =>
  change(grant, (now) => ({ next: { ...now, everywhere }, did: everywhere ? "Opened all over India" : `Open in ${areaWords({ ...now, everywhere: false })} only` }));

/**
 * Approved shops in each open area, those in no other (they go when it closes), and the ones outside
 * them all: those keep their link and QR but customers nearby don't find them.
 */
export async function shopsByArea(served = platformFacts().served) {
  const rows = await query<{ slug: string; name: string; area: string; city: string; geo: LatLng | null }>(
    `SELECT data->>'slug' AS slug, data->>'name' AS name, data->>'area' AS area, data->>'city' AS city, data->'geo' AS geo
       FROM vm.row WHERE tbl = 'shops' AND data->>'status' = 'APPROVED' ORDER BY data->>'name'`
  );
  const homes = rows.filter((row) => row.geo).map((row) => served.cities.filter((area) => openIn({ everywhere: false, cities: [area] }, row.geo)).map((area) => area.id));
  const count = (test: (ids: string[], id: string) => boolean) => Object.fromEntries(served.cities.map(({ id }) => [id, homes.filter((ids) => test(ids, id)).length])) as Record<string, number>;
  return {
    inside: count((ids, id) => ids.includes(id)),
    only: count((ids, id) => ids.length === 1 && ids[0] === id),
    outside: rows.filter((row) => row.geo && !openIn({ ...served, everywhere: false }, row.geo)).map(({ slug, name, area, city }) => ({ slug, name, area, city }))
  };
}
