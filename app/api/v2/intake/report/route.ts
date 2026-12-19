import { z } from "zod";
import { LISTING_PROBLEMS } from "@/features/support/intake";
import { grantFor } from "@/server/auth/session";
import { body, clientIp, json, route } from "@/server/http";
import { fileReport } from "@/server/intake";
import { limit } from "@/server/ops/limit";

/** Report this listing (W23): anyone can send one; a signed-in customer's number goes with it. */
export const POST = route(async (request: Request) => {
  limit(request, "intake", 0.1, 3);
  const input = await body(
    request,
    z
      .object({
        shopId: z.string().regex(/^[\w-]{2,64}$/),
        itemId: z.string().regex(/^[\w-]{1,80}$/).nullish(),
        problem: z.enum(LISTING_PROBLEMS),
        detail: z.string().max(2_000)
      })
      .strict(),
    8 * 1024
  );
  const grant = await grantFor(request);
  const reporter = grant.role === "customer" ? { phone: grant.phone, name: grant.name ?? null } : { phone: null };
  const ticket = await fileReport(input, clientIp(request), reporter);
  return json({ ticket });
});
