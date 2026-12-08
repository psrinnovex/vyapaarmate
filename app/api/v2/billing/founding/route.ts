import { FOUNDING } from "@/features/billing/plans";
import { foundingLeft } from "@/server/billing/service";
import { json, route } from "@/server/http";

/** Founding 100 places left in each launch region (pricing page, sign-up). */
export const GET = route(async () => {
  const left = await foundingLeft();
  return json({ left, total: FOUNDING.seats, days: FOUNDING.days }, { headers: { "cache-control": "public, max-age=60" } });
});
