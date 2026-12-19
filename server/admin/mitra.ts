import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { gatewayToken } from "@/server/mitra/ask";
import type { Grant } from "@/server/sync/visibility";

/** How much Mitra's model is used, for the team's AI engine page. Only counts: questions are not kept. */
export async function mitraUse(grant: Grant, request?: Request) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
  const [row] = await query<{ today: number; month: number; shops: number }>(
    `SELECT count(*) FILTER (WHERE at >= date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')::int AS today,
            count(*)::int AS month,
            count(DISTINCT shop_id)::int AS shops
       FROM vm.mitra_use WHERE at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`
  ).catch(() => [{ today: 0, month: 0, shops: 0 }]);
  return { today: row?.today ?? 0, month: row?.month ?? 0, shops: row?.shops ?? 0, gateway: Boolean(gatewayToken(request)) };
}
