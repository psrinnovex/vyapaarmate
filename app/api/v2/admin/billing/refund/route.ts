import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { adminRefund } from "@/server/billing/admin";
import { body, json, route } from "@/server/http";

/** Refunds a plan payment: a GST credit note and, for online payments, the money back. */
export const POST = route(async (request: Request) => {
  const input = await body(request, z.object({ invoiceId: z.string().max(64), reason: z.string().min(3).max(200) }));
  return json(await adminRefund(await grantFor(request), input.invoiceId, input.reason));
});
