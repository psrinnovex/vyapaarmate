import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, HttpError, json, route } from "@/server/http";
import { askMitra, gatewayToken } from "@/server/mitra/ask";

export const maxDuration = 30;

/** Ask Mitra about the shop or about VyapaarMate (owner and staff). */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(
    request,
    z.object({
      shopId: z.string().max(64).optional(),
      question: z.string().max(600),
      history: z.array(z.object({ q: z.string().max(600), a: z.string().max(3000) })).max(12).optional()
    }),
    32 * 1024
  );
  const shopId = input.shopId ?? grant.shopId;
  if (!shopId) throw new HttpError(401, "Sign in to your business first");
  return json(await askMitra(grant, { shopId, question: input.question, history: input.history }, gatewayToken(request)));
});
