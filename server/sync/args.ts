import { z } from "zod";
import type { Mutation, MutationName } from "@/features/sync/model";

/**
 * The shape of every change a device may send. The shared rules (features/sync/model.ts) decide
 * whether a change is allowed; this only makes sure the server never runs them on malformed input.
 */

const id = z.string().min(1).max(80);
const text = (max: number) => z.string().max(max);
const paise = z.number().int().min(0).max(10_000_000_00);
const phone = z.string().max(20);
const imageId = z.string().max(80).nullable();

const shopPatch = z
  .object({
    name: text(80),
    local: text(80),
    tagline: text(140),
    area: text(80),
    city: text(60),
    phone,
    upi: text(260),
    hours: text(80),
    legalName: text(120),
    address: text(300),
    gstin: text(15),
    // The shared rules allow only GST_SHOP_RATES (0, 5 or 18%).
    gstBps: z.number().int().min(0).max(2800),
    fssai: text(14),
    prepMinutes: z.number().int().min(0).max(600),
    delivery: z.boolean(),
    deliveryFee: paise,
    plan: z.enum(["FREE", "GROWTH", "PRO"]),
    logo: imageId,
    cover: imageId,
    photos: z.array(z.string().max(80)).max(8),
    counterPay: z.enum(["all", "known", "off"]),
    counterMax: paise,
    geo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict().nullable(),
    reachKm: z.number().int().min(1).max(15),
    hoursSun: text(80),
    holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60),
    pickup: z.boolean(),
    dineIn: z.boolean(),
    laterToday: z.boolean(),
    autoAccept: z.boolean()
  })
  .partial()
  .strict();

export const argSchemas: { [N in MutationName]: z.ZodType } = {
  "order.place": z
    .object({
      shopId: id,
      customer: z.object({ name: text(80), phone, updates: z.boolean(), offers: z.boolean() }).strict(),
      type: z.enum(["PICKUP", "DELIVERY", "DINE_IN", "SERVICE_AT_LOCATION"]),
      lines: z.array(z.object({ itemId: id, qty: z.number().int().min(1).max(50) }).strict()).min(1).max(60),
      note: text(240).optional(),
      slot: z.number().int().positive().nullable().optional(),
      offerCode: text(24).optional(),
      // ONLINE: the customer pays through the shop's own gateway (Pro shops with it connected).
      method: z.enum(["UPI", "CASH", "ONLINE"])
    })
    .strict(),
  "order.counter": z
    .object({
      shopId: id,
      lines: z.array(z.object({ itemId: id, qty: z.number().int().min(1).max(999) }).strict()).min(1).max(100),
      customer: z.object({ name: text(80), phone, updates: z.boolean() }).strict().nullable().optional(),
      type: z.enum(["PICKUP", "DINE_IN", "SERVICE_AT_LOCATION"]),
      method: z.enum(["CASH", "UPI"]).nullable(),
      done: z.boolean(),
      discount: paise.optional(),
      note: text(240).optional(),
      ref: text(60).optional()
    })
    .strict(),
  "order.status": z.object({ orderId: id, status: z.enum(["NEW", "ACCEPTED", "PREPARING", "READY", "DELIVERED", "CANCELLED"]), reason: text(200).optional() }).strict(),
  "order.cancel": z.object({ orderId: id, reason: text(200) }).strict(),
  "payment.record": z.object({ orderId: id, method: z.enum(["UPI", "CASH"]), ref: text(60).optional(), via: z.enum(["shop", "alert"]).optional() }).strict(),
  "payment.claim": z.object({ orderId: id, ref: z.string().max(24).optional() }).strict(),
  "payment.unconfirmed": z.object({ orderId: id, note: text(160).optional() }).strict(),
  "order.noshow": z.object({ orderId: id }).strict(),
  "order.dispute": z.object({ orderId: id }).strict(),
  "item.available": z.object({ itemId: id, available: z.boolean() }).strict(),
  "item.price": z.object({ itemId: id, price: paise }).strict(),
  "item.stock": z.object({ itemId: id, stock: z.number().int().min(0).max(100_000).nullable() }).strict(),
  "item.add": z
    .object({
      shopId: id,
      categoryId: id,
      name: text(80),
      price: paise,
      food: z.enum(["VEG", "NON_VEG", "EGG"]).optional(),
      minutes: z.number().int().min(0).max(600).optional(),
      photo: imageId.optional(),
      description: text(300).optional(),
      alsoIn: z.array(id).max(10).optional()
    })
    .strict(),
  "item.update": z
    .object({
      itemId: id,
      patch: z
        .object({ name: text(80), categoryId: id, food: z.enum(["VEG", "NON_VEG", "EGG"]), minutes: z.number().int().min(0).max(600), photo: imageId, description: text(300), alsoIn: z.array(id).max(10) })
        .partial()
        .strict()
    })
    .strict(),
  "item.remove": z.object({ itemId: id }).strict(),
  "category.add": z.object({ shopId: id, name: text(40) }).strict(),
  "category.update": z.object({ categoryId: id, name: text(40) }).strict(),
  "category.order": z.object({ shopId: id, ids: z.array(id).max(60) }).strict(),
  "category.remove": z.object({ categoryId: id }).strict(),
  "shop.open": z.object({ shopId: id, open: z.boolean() }).strict(),
  "shop.update": z.object({ shopId: id, patch: shopPatch }).strict(),
  "shop.register": z
    .object({
      name: text(80),
      local: text(80),
      script: z.enum(["te", "kn", "hi"]),
      kind: z.enum(["tiffin", "kitchen", "bakery", "kirana", "salon", "clinic"]),
      area: text(80),
      city: text(60),
      state: text(60),
      phone,
      owner: text(80),
      legalName: text(120),
      address: text(300),
      gstin: text(15),
      fssai: text(14),
      upi: text(260),
      // Ignored: every shop starts on Free (older apps sent STARTER).
      plan: z.enum(["FREE", "GROWTH", "PRO", "STARTER"]).optional(),
      geo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict().nullable().optional(),
      reachKm: z.number().int().min(1).max(15).optional()
    })
    .strict(),
  "shop.review": z.object({ shopId: id, decision: z.enum(["APPROVED", "REJECTED"]), note: text(300).optional() }).strict(),
  "shop.resubmit": z.object({ shopId: id, legalName: text(200).optional() }).strict(),
  "shop.change": z.object({ shopId: id, decision: z.enum(["APPROVED", "REJECTED", "WITHDRAWN"]), note: text(300).optional(), at: z.number().int().nonnegative().optional(), local: text(80).optional() }).strict(),
  "offer.active": z.object({ offerId: id, active: z.boolean() }).strict(),
  "offer.add": z
    .object({
      shopId: id,
      code: text(24),
      title: text(80),
      percent: z.number().int().min(0).max(90),
      minOrder: paise,
      rupees: paise.optional(),
      starts: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      ends: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      perCustomer: z.number().int().min(0).max(20).optional()
    })
    .strict(),
  "message.remind": z.object({ shopId: id, customerId: id, text: text(500) }).strict(),
  "message.sent": z.object({ messageId: id }).strict(),
  "campaign.send": z
    .object({ shopId: id, name: text(60), audience: z.enum(["everyone", "regulars", "away"]), text: text(700), sendAt: z.number().int().nonnegative().nullable().optional() })
    .strict(),
  "campaign.cancel": z.object({ shopId: id, campaignId: id }).strict(),
  "ticket.status": z.object({ ticketId: id, status: z.enum(["OPEN", "WAITING", "RESOLVED"]) }).strict(),
  "ticket.open": z.object({ orderId: id, subject: text(80), detail: text(600) }).strict(),
  "ticket.ask": z.object({ shopId: id, subject: text(80), detail: text(1000), device: text(1500).optional(), asked: z.array(text(300)).max(8).optional() }).strict(),
  "ticket.help": z.object({ asked: z.array(text(300)).max(8), detail: text(1000).optional(), name: text(60).optional(), orderId: id.nullable().optional(), device: text(1500).optional() }).strict(),
  "ticket.reply": z.object({ ticketId: id, text: text(1000) }).strict(),
  "order.rate": z.object({ orderId: id, stars: z.number().int().min(1).max(5), tags: z.array(text(40)).max(8), note: text(400) }).strict(),
  // The VyapaarMate team (the server checks each person's role first, features/team.ts)
  "shop.suspend": z.object({ shopId: id, reason: text(300) }).strict(),
  "shop.unsuspend": z.object({ shopId: id }).strict(),
  "item.hide": z.object({ itemId: id, reason: text(200) }).strict(),
  "item.unhide": z.object({ itemId: id }).strict(),
  "ticket.notice": z.object({ shopId: id, subject: text(80), detail: text(1000) }).strict(),
  "note.add": z.object({ on: z.enum(["shop", "ticket"]), ref: id, text: text(1000) }).strict(),
  "case.assign": z.object({ ticketId: id, assignee: id.nullable() }).strict(),
  "case.ack": z.object({ ticketId: id }).strict(),
  "case.link": z.object({ ticketId: id, orderId: id.nullable() }).strict(),
  "report.close": z.object({ ticketId: id, outcome: z.enum(["hidden", "kept", "asked"]), note: text(300).optional() }).strict(),
  "incident.start": z.object({ title: text(120) }).strict(),
  "incident.step": z.object({ incidentId: id, step: z.number().int().min(0).max(20), done: z.boolean() }).strict(),
  "incident.note": z.object({ incidentId: id, note: text(4000) }).strict(),
  "incident.close": z.object({ incidentId: id, note: text(4000) }).strict(),
  "switch.set": z.object({ key: z.enum(["registrations", "offers", "mitra", "orders", "signups"]), on: z.boolean(), note: text(200).optional() }).strict(),
  "coupon.add": z
    .object({
      code: text(20),
      kind: z.enum(["percent", "days"]),
      value: z.number().int().min(1).max(366),
      plan: z.enum(["growth", "pro"]),
      limit: z.number().int().min(1).max(100_000).nullable(),
      ends: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()
    })
    .strict(),
  "coupon.active": z.object({ code: text(20), active: z.boolean() }).strict()
};

export const mutationSchema = z.object({
  // Row ids are built from this, so it must be plain and long enough not to collide.
  id: z.string().regex(/^[A-Za-z0-9]{12,40}$/, "Change ids are 12 to 40 letters or digits."),
  name: z.enum(Object.keys(argSchemas) as [MutationName, ...MutationName[]]),
  args: z.unknown(),
  at: z.number()
});

export type ParsedMutation = { ok: true; mutation: Mutation } | { ok: false; id: string; error: string };

export function parseMutation(input: unknown): ParsedMutation {
  const head = mutationSchema.safeParse(input);
  const rawId = typeof (input as { id?: unknown })?.id === "string" ? String((input as { id: string }).id).slice(0, 40) : "";
  if (!head.success) return { ok: false, id: rawId, error: "This change could not be read. Update the app and try again." };
  const args = argSchemas[head.data.name].safeParse(head.data.args);
  if (!args.success) return { ok: false, id: head.data.id, error: "This change could not be read. Update the app and try again." };
  return { ok: true, mutation: { id: head.data.id, name: head.data.name, args: args.data, at: head.data.at } as Mutation };
}
