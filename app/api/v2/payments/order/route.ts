import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { startOrderPayment } from "@/server/payments/orders";

/** A customer pays an order online through the shop's own gateway (shops on Pro with it connected). */
export const POST = route(async (request: Request) => {
  const input = await body(request, z.object({ orderId: z.string().max(64), key: z.string().max(64).nullable().optional(), returnTo: z.string().max(300).optional() }));
  return json(await startOrderPayment(await grantFor(request), input));
});
