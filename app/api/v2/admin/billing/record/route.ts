import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { recordPlanPayment } from "@/server/billing/direct";
import { body, json, route } from "@/server/http";
import { cycleInput, planInput } from "../../../billing/schema";

/** A team member records a plan payment a shop made directly (UPI, bank transfer, cash, cheque). */
export const POST = route(async (request: Request) => {
  const input = await body(
    request,
    z
      .object({
        shopId: z.string().regex(/^[\w-]{2,64}$/),
        purpose: z.enum(["plan", "fees"]).optional(),
        plan: planInput,
        cycle: cycleInput,
        periods: z.number().int().min(1).max(24),
        amountPaise: z.number().int().min(100).max(100_000_000),
        via: z.enum(["upi", "bank", "cash", "cheque"]),
        ref: z.string().max(40).optional(),
        note: z.string().max(200).optional(),
        receivedAt: z.number().int().positive().optional(),
        claimId: z.string().max(40).optional()
      })
      .strict()
  );
  return json(await recordPlanPayment(await grantFor(request), input));
});
