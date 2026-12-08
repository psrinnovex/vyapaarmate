import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { adminBilling, adminGrant } from "@/server/billing/admin";
import { body, json, route } from "@/server/http";

/** The team's view: every shop's plan, money this month, recent payments (admin only). */
export const GET = route(async (request: Request) => json(await adminBilling(await grantFor(request))));

/** Gives a shop a plan without payment until a date (a pilot, a goodwill month). */
export const POST = route(async (request: Request) => {
  const input = await body(request, z.object({ shopId: z.string().max(64), plan: z.enum(["free", "growth", "pro"]), days: z.number().int().min(1).max(366), reason: z.string().min(3).max(200) }));
  return json(await adminGrant(await grantFor(request), input));
});
