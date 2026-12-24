import { z } from "zod";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";
import { createUpload } from "@/server/media/service";

/** Asks for an upload slot: answers with where to PUT the original. */
export const POST = route(async (request: Request) => {
  const input = await body(
    request,
    z.object({
      purpose: z.enum(["shop-logo", "shop-cover", "shop-photo", "item", "avatar", "document", "app-icon"]),
      shopId: z.string().max(80).nullable().default(null),
      contentType: z.string().max(60),
      bytes: z.number().int().positive(),
      label: z.string().max(20).nullable().optional()
    })
  );
  return json(await createUpload(await grantFor(request), input));
});
