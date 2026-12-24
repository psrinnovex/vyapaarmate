import { json, route } from "@/server/http";
import { query } from "@/server/db";
import { openIn } from "@/features/cities";
import { matchAreas, type Area } from "@/features/geo";
import { platformFacts } from "@/features/platform";

/**
 * Areas a customer can pick when they don't share their location (docs/reach.md): the areas of
 * approved, pinned shops in the open cities, with the middle of their pins. Public, like the shops' own addresses;
 * one query every five minutes whatever the traffic.
 */
let cache: { at: number; areas: Area[] } | null = null;

async function allAreas(): Promise<Area[]> {
  if (cache && Date.now() - cache.at < 300_000) return cache.areas;
  const rows = await query<{ label: string; lat: number; lng: number; shops: number }>(
    `SELECT concat_ws(', ', min(trim(data->>'area')), min(trim(data->>'city'))) AS label,
            round(avg((data->'geo'->>'lat')::float8)::numeric, 4)::float8 AS lat,
            round(avg((data->'geo'->>'lng')::float8)::numeric, 4)::float8 AS lng,
            count(*)::int AS shops
       FROM vm.row
      WHERE tbl = 'shops' AND data->>'status' = 'APPROVED' AND jsonb_typeof(data->'geo') = 'object'
        AND jsonb_typeof(data->'suspended') IS DISTINCT FROM 'object'
      GROUP BY lower(trim(data->>'area')), lower(trim(data->>'city'))`
  );
  cache = { at: Date.now(), areas: rows.map((r) => ({ label: r.label, lat: Number(r.lat), lng: Number(r.lng), shops: Number(r.shops) })) };
  return cache.areas;
}

export const GET = route(async (request: Request) => {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 60);
  const areas = matchAreas((await allAreas()).filter((area) => openIn(platformFacts().served, area)), q);
  return json({ areas }, { headers: { "Cache-Control": "public, max-age=60" } });
});
