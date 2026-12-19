import { query } from "@/server/db";
import { json, route } from "@/server/http";

/** Public numbers for the website (partners page): approved shops, their cities, orders handled. */
export const GET = route(async () => {
  const [row] = await query<{ shops: number; cities: number; orders: number }>(
    `SELECT (SELECT count(*)::int FROM vm.row WHERE tbl = 'shops' AND data->>'status' = 'APPROVED' AND jsonb_typeof(data->'suspended') IS DISTINCT FROM 'object') AS shops,
            (SELECT count(DISTINCT lower(data->>'city'))::int FROM vm.row WHERE tbl = 'shops' AND data->>'status' = 'APPROVED' AND jsonb_typeof(data->'suspended') IS DISTINCT FROM 'object') AS cities,
            (SELECT count(*)::int FROM vm.row WHERE tbl = 'orders') AS orders`
  );
  return json(row, { headers: { "cache-control": "public, max-age=300" } });
});
