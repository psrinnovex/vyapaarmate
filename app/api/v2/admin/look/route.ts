import { revalidatePath } from "next/cache";
import { z } from "zod";
import { READY_ART } from "@/features/festivals";
import { lookBoard, planReady, removeFestival, saveFestival, saveIcon } from "@/server/admin/look";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";

/** The app icons and the planned festivals (team only). */
export const GET = route(async (request: Request) => json(await lookBoard(await grantFor(request))));

const icon = z.string().max(80).nullable();
const app = z.enum(["customer", "business"]);
const said = z.string().max(400);
const art = z.enum(READY_ART as [(typeof READY_ART)[number], ...typeof READY_ART]);
const change = z.discriminatedUnion("part", [
  z.object({ part: z.literal("icon"), apps: z.array(app).min(1).max(2), icon }),
  z.object({
    part: z.literal("festival"),
    id: z.string().max(40).nullable(),
    value: z.object({
      name: z.string().max(80),
      day: z.number().int(),
      from: z.number().int(),
      until: z.number().int(),
      prepare: z.number().int(),
      art,
      icons: z.object({ customer: icon, business: icon }),
      customers: z.object({ text: said, kind: z.enum(["tiffin", "kitchen", "bakery", "kirana", "salon", "clinic"]).nullable() }).nullable(),
      businesses: z.object({ text: said }).nullable()
    })
  }),
  z.object({ part: z.literal("ready"), arts: z.array(art).min(1).max(READY_ART.length) }),
  z.object({ part: z.literal("remove"), id: z.string().max(40) })
]);

/** One change by someone whose role includes it; answers with the page as it is now. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, change);
  if (input.part === "icon") await saveIcon(grant, input.apps, input.icon);
  else if (input.part === "festival") await saveFestival(grant, input.id, input.value);
  else if (input.part === "ready") await planReady(grant, input.arts);
  else await removeFestival(grant, input.id);
  // Every page carries the icon and the festivals: each is made again on its next visit.
  revalidatePath("/", "layout");
  return json(await lookBoard(grant));
});
