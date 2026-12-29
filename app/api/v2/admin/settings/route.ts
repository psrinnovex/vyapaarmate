import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cancelPrices, inviteGuest, openLaunch, planLaunch, planPrices, removeGateway, removeGuest, saveAppRule, saveCompany, saveGateway, saveNotice, savePayee } from "@/server/admin/platform";
import { closeArea, openArea, openEverywhere } from "@/server/admin/areas";
import { consoleSettings } from "@/server/admin/settings";
import { checkWhatsApp, chooseNumber, codesOnWhatsApp, connectWhatsApp, numberPin, removeWhatsApp, testWhatsApp } from "@/server/admin/whatsapp";
import { grantFor } from "@/server/auth/session";
import { body, json, route } from "@/server/http";

/** Connecting WhatsApp asks Meta a dozen things, one after another. */
export const maxDuration = 60;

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
  z.object({
    part: z.literal("area"),
    value: z.object({ id: z.string().max(90), name: z.string().max(60), city: z.string().max(60).nullish(), also: text, lat: z.number(), lng: z.number(), km: z.number(), shape: z.array(z.tuple([z.number(), z.number()])).max(200).optional(), near: z.number().optional(), pins: z.array(z.string().max(6)).max(40) }).strict()
  }),
  z.object({ part: z.literal("close-area"), id: z.string().max(90) }),
  z.object({ part: z.literal("everywhere"), on: z.boolean() }),
  z.object({ part: z.literal("gateway"), value: z.object({ appId: z.string().max(200), secret: z.string().max(300) }).nullable(), code }),
  z.object({ part: z.literal("payee"), value: z.object({ name: text, upi: text, bankAccount: text, ifsc: text, bankName: text, phone: text }), code }),
  z.object({ part: z.literal("whatsapp"), value: z.object({ appId: z.string().max(60), wabaId: z.string().max(60), secret: z.string().max(200), token: z.string().max(2000) }).nullable(), code }),
  z.object({ part: z.literal("whatsapp-check") }),
  z.object({ part: z.literal("whatsapp-number"), phoneId: z.string().max(60) }),
  z.object({ part: z.literal("whatsapp-pin"), pin: z.string().max(20) }),
  z.object({ part: z.literal("whatsapp-codes"), on: z.boolean() }),
  z.object({ part: z.literal("whatsapp-test"), phone: z.string().max(20) })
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
  else if (input.part === "area") await openArea(grant, input.value);
  else if (input.part === "close-area") await closeArea(grant, input.id);
  else if (input.part === "everywhere") await openEverywhere(grant, input.on);
  else if (input.part === "gateway") await (input.value ? saveGateway(grant, { ...input.value, code: input.code }) : removeGateway(grant, input.code));
  else if (input.part === "payee") await savePayee(grant, { ...input.value, code: input.code });
  else {
    if (input.part === "whatsapp") await (input.value ? connectWhatsApp(grant, { ...input.value, code: input.code }) : removeWhatsApp(grant, input.code));
    else if (input.part === "whatsapp-check") await checkWhatsApp(grant);
    else if (input.part === "whatsapp-number") await chooseNumber(grant, input.phoneId);
    else if (input.part === "whatsapp-pin") await numberPin(grant, input.pin);
    else if (input.part === "whatsapp-codes") await codesOnWhatsApp(grant, input.on);
    else await testWhatsApp(grant, input.phone);
    // No page shows any of this.
    return json(await consoleSettings(grant));
  }
  // Every page shows company details, prices, the notice or the launch somewhere: each is made again on its next visit.
  revalidatePath("/", "layout");
  return json(await consoleSettings(grant));
});
