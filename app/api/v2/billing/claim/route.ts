import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { claimPlanPayment } from "@/server/billing/direct";
import { HttpError, body, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { cycleInput, planInput } from "../schema";

/** The owner says they paid VyapaarMate directly; the team checks the bank and records it. */
export const POST = route(async (request: Request) => {
  limit(request, "billing.claim", 0.05, 5);
  const grant = await grantFor(request);
  const input = await body(
    request,
    z
      .object({
        shopId: z.string().regex(/^[\w-]{2,64}$/).optional(),
        plan: planInput,
        cycle: cycleInput,
        periods: z.number().int().min(1).max(24),
        amountPaise: z.number().int().min(100).max(100_000_000),
        via: z.enum(["upi", "bank", "cheque"]),
        ref: z.string().max(40),
        note: z.string().max(200).optional()
      })
      .strict()
  );
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in as the owner to continue.");
  return json(await claimPlanPayment(grant, { ...input, shopId }));
});
