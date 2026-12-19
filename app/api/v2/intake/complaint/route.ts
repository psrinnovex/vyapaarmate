import { z } from "zod";
import { COMPLAINT_ABOUT } from "@/features/support/intake";
import { body, clientIp, json, route } from "@/server/http";
import { fileComplaint } from "@/server/intake";
import { limit } from "@/server/ops/limit";

/** Raise a complaint (W18): anyone can send one; it reaches the VyapaarMate team as a ticket. */
export const POST = route(async (request: Request) => {
  limit(request, "intake", 0.1, 3);
  const input = await body(
    request,
    z
      .object({
        about: z.enum(COMPLAINT_ABOUT),
        order: z.string().max(120),
        phone: z.string().max(20),
        what: z.string().max(4_000)
      })
      .strict(),
    8 * 1024
  );
  const ticket = await fileComplaint(input, clientIp(request));
  return json({ ticket });
});
