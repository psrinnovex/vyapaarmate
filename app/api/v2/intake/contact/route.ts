import { z } from "zod";
import { body, clientIp, json, route } from "@/server/http";
import { fileContact } from "@/server/intake";
import { limit } from "@/server/ops/limit";

/** The Contact page (W08): a message that reaches the VyapaarMate team as a ticket. */
export const POST = route(async (request: Request) => {
  limit(request, "intake", 0.1, 3);
  const input = await body(
    request,
    z
      .object({
        name: z.string().max(200),
        phone: z.string().max(20),
        email: z.string().max(200),
        shop: z.string().max(200),
        message: z.string().max(4_000)
      })
      .strict(),
    8 * 1024
  );
  const ticket = await fileContact(input, clientIp(request));
  return json({ ticket });
});
