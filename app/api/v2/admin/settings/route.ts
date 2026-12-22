import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cancelPrices, inviteGuest, openLaunch, planLaunch, planPrices, removeGateway, removeGuest, saveAppRule, saveCompany, saveGateway, saveNotice, savePayee } from "@/server/admin/platform";
import { consoleSettings } from "@/server/admin/settings";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";

/** How payments, WhatsApp and email are set up here, and what an Admin can change, without any key (team only). */
export const GET = route(async (request: Request) => json(await consoleSettings(await grantFor(request))));

const text = z.string().max(500).nullable();
const code = z.string().trim().min(6, "Enter the 6-digit code from your authenticator app").max(10);
const change = z.discriminatedUnion("part", [
  z.object({
    part: z.literal("company"),
    value: z.object({ cin: text, gstin: text, office: text, email: text, phone: text, supportPhone: text, grievanceName: text, grievanceEmail: text, grievancePhone: text, courtsCity: text }).partial().strict()
  }),
  z.object({ part: z.literal("prices"), value: z.object({ growth: z.number().int(), pro: z.number().int(), from: z.number().int() }).nullable() }),
  z.object({ part: z.literal("app"), app: z.enum(["customer", "business"]), value: z.object({ min: z.string().max(20), link: text }) }),
  z.object({ part: z.literal("notice"), value: z.object({ text: z.string().max(400), to: z.enum(["customer", "business", "both"]), until: z.number().int() }).nullable() }),
  z.object({ part: z.literal("launch"), open: z.boolean() }),
  z.object({ part: z.literal("launch-day"), value: z.number().int().nullable() }),
  z.object({ part: z.literal("guest"), value: z.object({ who: z.string().max(120), name: z.string().max(80) }) }),
  z.object({ part: z.literal("unguest"), who: z.string().max(120) }),
  z.object({ part: z.literal("gateway"), value: z.object({ appId: z.string().max(200), secret: z.string().max(300) }).nullable(), code }),
  z.object({ part: z.literal("payee"), value: z.object({ name: text, upi: text, bankAccount: text, ifsc: text, bankName: text, phone: text }), code })
]);

/** One change of one part, by an Admin; answers with the settings as they are now. */
export const POST = route(async (request: Request) => {
  const grant = await grantFor(request);
  const input = await body(request, change);
  if (input.part === "company") await saveCompany(grant, input.value);
  else if (input.part === "prices") await (input.value ? planPrices(grant, input.value) : cancelPrices(grant));
  else if (input.part === "app") await saveAppRule(grant, input.app, input.value);
  else if (input.part === "notice") await saveNotice(grant, input.value);
  else if (input.part === "launch") await openLaunch(grant, input.open);
  else if (input.part === "launch-day") await planLaunch(grant, input.value);
  else if (input.part === "guest") await inviteGuest(grant, input.value);
  else if (input.part === "unguest") await removeGuest(grant, input.who);
  else if (input.part === "gateway") await (input.value ? saveGateway(grant, { ...input.value, code: input.code }) : removeGateway(grant, input.code));
  else await savePayee(grant, { ...input.value, code: input.code });
  // Every page shows company details, prices, the notice or the launch somewhere: each is made again on its next visit.
  revalidatePath("/", "layout");
  return json(await consoleSettings(grant));
});
