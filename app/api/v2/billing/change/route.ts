import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { scheduleChange } from "@/server/billing/service";
import { body, HttpError, json, route } from "@/server/http";
import { addonsInput, cycleInput, shopIdInput } from "../schema";

/** Moves to a smaller plan, monthly billing or fewer extras when this period ends (B60). */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, z.object({ shopId: shopIdInput, plan: z.enum(["free", "growth", "pro"]), cycle: cycleInput.optional(), addons: addonsInput }));
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to change the plan.");
  return json(await scheduleChange(grant, shopId, input));
});
