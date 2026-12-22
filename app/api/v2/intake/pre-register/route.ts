import { z } from "zod";
import { isLang } from "@/features/i18n/langs";
import { cleanSource } from "@/features/launch";
import { body, clientIp, json, route } from "@/server/http";
import { limit } from "@/server/ops/limit";
import { preRegister } from "@/server/preregister";

/** Pre-registration (/pre-register): a shop or a customer who wants to be told when VyapaarMate opens. */
export const POST = route(async (request: Request) => {
  limit(request, "pre-register", 0.2, 5);
  const input = await body(
    request,
    z
      .object({
        kind: z.enum(["shop", "customer"]),
        name: z.string().max(80, "Use a shorter name"),
        phone: z.string().max(20, "Enter a 10-digit mobile number"),
        email: z.string().max(120, "Use a shorter email address"),
        shopName: z.string().max(80, "Use a shorter business name"),
        shopKind: z.string().max(40),
        town: z.string().max(80, "Use a shorter place name"),
        pin: z.string().max(10, "Enter the 6-digit PIN code"),
        agree: z.literal(true, { errorMap: () => ({ message: "Tick the box so we may contact you" }) }),
        lang: z.string().max(5).optional(),
        from: z.string().max(80).nullish(),
        /** Left empty by people, who never see it; filled in by form robots. */
        website: z.string().max(200).optional()
      })
      .strict(),
    8 * 1024
  );
  return json(await preRegister({ ...input, lang: isLang(input.lang) ? input.lang : "en", source: cleanSource(input.from) }, clientIp(request)));
});
