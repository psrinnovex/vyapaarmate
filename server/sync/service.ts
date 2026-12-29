import { approvalRefusal, FIRST_AREAS, openIn, shopRefusal, type Served } from "@/features/areas";
import { MAX_REACH_KM, ROUNDING_KM, inIndia, roundNear, withinReach, type LatLng } from "@/features/geo";
import { disputeMark, markOrder, trustOf } from "@/server/trust";
import type { PoolClient } from "pg";
import { applyChanges, emptyWorld, MutationError, runMutation, SWITCHES_ID, type Actor, type Change, type DayStat, type Mutation, type SyncEvent, type Table, type World } from "@/features/sync/model";
import { pool, query, tx, type Db } from "@/server/db";
import { parseMutation } from "./args";
import { dayTotals } from "./history";
import { mergeHistory } from "@/features/mitra/days";
import { ORDERS_PAUSED, platformFacts } from "@/features/platform";
import { checkRefs } from "@/server/media/service";
import { accessIn, audienceOf, BUSINESS, isStaffOf, orderAudience, PUBLIC, shapeChange, shapeRow, teamSees, ticketAudience, type Grant } from "./visibility";
import { loadFor, PLATFORM, TEAM_TABLES, targetShop, writeRows } from "./store";
import { TITLE as REASON_TITLE } from "@/features/support/mitra";
import { moreBusinessesNote } from "@/server/businesses";
import { kickJobs } from "@/server/jobs/kick";
import { whatsAppLive } from "@/server/notify/senders";
import { accessOf, teamCan, teamRefusal } from "@/features/team";
import { auditKind, recordAudit } from "@/server/admin/audit";

/**
 * VyapaarSync on the server. Devices send changes (push), load what they may see (snapshot) and
 * catch up per business (pull). Every change runs the same rules the device ran, against the
 * rows in Postgres, with its business locked; it is written with its event in one transaction.
 */

export interface PushResult {
  mutationId: string;
  ok: boolean;
  shopId?: string;
  seq?: number;
  error?: string;
  /** Server only: how many follow-up jobs the change queued (not sent to devices). */
  jobs?: number;
}

export function actorFor(grant: Grant): Actor {
  return {
    role: grant.role === "staff" ? "owner" : grant.role,
    shopId: grant.shopId,
    device: grant.device,
    // The verified phone; the rules check it only when someone orders or cancels as a customer.
    phone: grant.phone,
    // Someone signed in with an email code owns their orders through the account.
    account: grant.accountId,
    ...(grant.name ? { name: grant.name } : {})
  };
}

const BUSY = "Too many people are changing this business at once. Your change will be sent again.";

/** Runs and records a list of changes in order; each is its own transaction. */
export async function push(grant: Grant, inputs: unknown[]): Promise<PushResult[]> {
  const results: PushResult[] = [];
  for (const input of inputs.slice(0, 50)) {
    const parsed = parseMutation(input);
    if (!parsed.ok) {
      results.push({ mutationId: parsed.id, ok: false, error: parsed.error });
      continue;
    }
    results.push(await pushOne(grant, parsed.mutation));
  }
  return results;
}

async function recorded(db: Db, grant: Grant, id: string): Promise<PushResult | null> {
  const { rows } = await db.query("SELECT shop_id, device, account_id, ok, seq, error FROM vm.mutation WHERE id = $1", [id]);
  const row = rows[0];
  if (!row) return null;
  if (row.device !== grant.device || (row.account_id ?? null) !== grant.accountId) return { mutationId: id, ok: false, error: "This change id was already used." };
  const result: PushResult = { mutationId: id, ok: row.ok };
  if (row.shop_id) result.shopId = row.shop_id;
  if (row.seq !== null) result.seq = Number(row.seq);
  if (row.error) result.error = row.error;
  return result;
}

async function record(db: PoolClient, grant: Grant, mutation: Mutation, result: PushResult) {
  await db.query("INSERT INTO vm.mutation (id, shop_id, account_id, device, name, ok, seq, error) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)", [
    mutation.id,
    result.shopId ?? null,
    grant.accountId,
    grant.device,
    mutation.name,
    result.ok,
    result.seq ?? null,
    result.error ?? null
  ]);
}

const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);

/**
 * What every committed change tells the live streams: the business, its new position, and "s"
 * when a shop row changed (open, name, logo...), so the shops directory can follow along too.
 */
export function notifyPayload(shopId: string, seq: number, changes: Change[]) {
  return `${shopId}:${seq}:${changes.some((c) => c.table === "shops") ? "s" : ""}`;
}

export async function pushOne(grant: Grant, mutation: Mutation): Promise<PushResult> {
  const earlier = await recorded(pool(), grant, mutation.id);
  if (earlier) return earlier;
  const shopId = await targetShop(pool(), mutation);
  if (!shopId) return { mutationId: mutation.id, ok: false, error: "This no longer exists. Pull down to refresh." };

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await tx(async (db) => {
        // Lock the business: changes to one business run one after another.
        await db.query("INSERT INTO vm.shop_head (shop_id) VALUES ($1) ON CONFLICT DO NOTHING", [shopId]);
        const head = await db.query("SELECT seq FROM vm.shop_head WHERE shop_id = $1 FOR UPDATE", [shopId]);
        const again = await recorded(db, grant, mutation.id);
        if (again) return again;

        const now = Date.now();
        const before = await loadFor(db, mutation, shopId, now, { phone: grant.phone, accountId: grant.accountId });
        const photos = photoProblem(grant, mutation, shopId);
        const problem = photos ? await photos : null;
        if (problem) {
          const result: PushResult = { mutationId: mutation.id, ok: false, shopId, error: problem };
          await record(db, grant, mutation, result);
          return result;
        }
        let draft;
        try {
          const actor = actorFor(grant);
          // Staff work for one business; their own needs a number that is not on a team.
          if (mutation.name === "shop.register" && grant.role === "staff") throw new MutationError("This number is on a business's team. Register your own business with another number, or ask the owner to remove you first.");
          // Offers cost the business money and speak in its name, so only the owner sends them.
          if (mutation.name.startsWith("campaign.") && grant.role === "staff") throw new MutationError("Only the owner can send or stop WhatsApp offers.");
          if (mutation.name === "campaign.send" && !whatsAppLive()) throw new MutationError("WhatsApp offers start once VyapaarMate's WhatsApp number is connected. Our team is setting it up.");
          // The team's roles (features/team.ts): each action needs the permission it names.
          if (grant.role === "admin" && !teamCan(accessIn(grant), mutation.name)) throw new MutationError(teamRefusal(mutation.name));
          // Correcting a shop is its pin and reach. The rest, its UPI ID first of all, is its owner's to ask for (shop.change).
          if (mutation.name === "shop.update" && grant.role === "admin" && accessIn(grant) !== "all" && Object.keys((mutation.args as { patch?: object }).patch ?? {}).some((key) => key !== "geo" && key !== "reachKm")) {
            throw new MutationError("Only an Admin on the VyapaarMate team can change a shop's other details");
          }
          if (mutation.name === "case.assign") await requireTeammate(db, (mutation.args as { assignee: string | null }).assignee);
          // Switches the team sets for every business (Settings in the team console).
          if (mutation.name === "shop.register" || mutation.name === "campaign.send") {
            const off = await switchedOff(db, mutation.name === "shop.register" ? "registrations" : "offers");
            if (off) throw new MutationError(mutation.name === "shop.register" ? "New businesses can't register right now. Try again later, or write to support" : "WhatsApp offers are paused for every business right now. Try again later");
          }
          // New shops join, and are approved, in the open areas (features/areas.ts). Without a pin the team sets it first.
          if (mutation.name === "shop.register" || (mutation.name === "shop.review" && (mutation.args as { decision: string }).decision === "APPROVED")) {
            const shop = mutation.name === "shop.review" ? before.shops[shopId] : null;
            const pin = shop ? shop.geo : (mutation.args as { geo?: LatLng | null }).geo;
            const served = await openAreas(db);
            if (pin && !openIn(served, pin)) throw new MutationError(shop ? approvalRefusal(shop.name) : shopRefusal(served));
          }
          // Only what customers send: a shop still takes orders by phone and at the counter.
          if (mutation.name === "order.place" && (grant.role === "customer" || grant.shopId !== shopId) && (await switchedOff(db, "orders"))) throw new MutationError(ORDERS_PAUSED);
          // How many businesses an owner may run follows their best plan (features/sync/businesses).
          if (mutation.name === "shop.register" && grant.accountId) {
            const note = await moreBusinessesNote(db, grant.accountId);
            if (note) throw new MutationError(note);
          }
          // Paying at the counter depends on the customer's record at every shop (server/trust).
          if (mutation.name === "order.place" && (mutation.args as { method?: string }).method === "CASH" && (grant.role === "customer" || grant.shopId !== shopId)) {
            actor.payAtCounter = grant.phone ? (await trustOf(grant.phone, db)).payAtCounter : false;
          }
          draft = runMutation(before, mutation, actor, now);
        } catch (error) {
          if (!(error instanceof MutationError)) throw error;
          const result: PushResult = { mutationId: mutation.id, ok: false, shopId, error: error.message };
          await record(db, grant, mutation, result);
          return result;
        }
        const eventShop = draft.shopId || PLATFORM;
        if (eventShop !== shopId) throw new Error(`${mutation.name} produced an event for ${eventShop}, expected ${shopId}.`);

        const after = applyChanges(before, draft.changes);
        await writeRows(db, after, draft.changes, shopId);
        const seq = Number(head.rows[0].seq) + 1;
        const audience = draft.changes.map((change) => audienceOf(change, before, after));
        await db.query(
          "INSERT INTO vm.event (shop_id, seq, id, kind, summary, changes, audience, at, by_device, mutation_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
          [shopId, seq, uid(), draft.kind, draft.summary, JSON.stringify(draft.changes), JSON.stringify(audience), now, grant.device, mutation.id]
        );
        await db.query("UPDATE vm.shop_head SET seq = $2 WHERE shop_id = $1", [shopId, seq]);
        const jobs = await queueFollowUps(db, draft, before, after, shopId);
        if (mutation.name === "shop.register" && grant.accountId) {
          // The person who registered runs it. A first business is the one their devices open; an
          // owner's next one joins their list, and each device picks which one it works on (server/businesses).
          await db.query("UPDATE vm.account SET role = 'owner', shop_id = $2 WHERE id = $1 AND role IN ('owner', 'customer') AND shop_id IS NULL", [grant.accountId, shopId]);
          await db.query("INSERT INTO vm.owner_shop (account_id, shop_id) SELECT id, $2 FROM vm.account WHERE id = $1 AND role = 'owner' ON CONFLICT DO NOTHING", [grant.accountId, shopId]);
          // Documents uploaded while registering now belong to the business, for the reviewers.
          await db.query("UPDATE vm.media SET shop_id = $2 WHERE account_id = $1 AND shop_id IS NULL AND purpose = 'document'", [grant.accountId, shopId]);
        }
        // Everything someone on the team changes goes in the audit log, in the same transaction.
        if (grant.role === "admin") {
          // The team's own records (notes, cases) live with the platform, but most are about one business: the entry names it.
          const about = shopId === PLATFORM ? await platformSubject(db, mutation.args) : null;
          const on = about ? about.name : shopId === PLATFORM ? (mutation.name === "switch.set" ? "Every business" : "VyapaarMate") : (after.shops[shopId]?.name ?? before.shops[shopId]?.name ?? shopId);
          await recordAudit({ grant, kind: auditKind(mutation.name), did: draft.summary, on, shopId: about ? about.id : shopId === PLATFORM ? null : shopId }, db);
        }
        await db.query("SELECT pg_notify('vm_event', $1)", [notifyPayload(shopId, seq, draft.changes)]);
        const result: PushResult = { mutationId: mutation.id, ok: true, shopId, seq };
        await record(db, grant, mutation, result);
        return jobs ? { ...result, jobs } : result;
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      // 23505: a duplicate id from a concurrent retry; 40001/40P01: retry the transaction.
      if (code === "23505") {
        const earlier2 = await recorded(pool(), grant, mutation.id);
        if (earlier2) return earlier2;
        return { mutationId: mutation.id, ok: false, error: "That name or link is already taken. Change it and try again." };
      }
      if (code === "40001" || code === "40P01" || code === "57014") {
        if (attempt < 2) continue;
        return { mutationId: mutation.id, ok: false, error: BUSY };
      }
      throw error;
    }
  }
  return { mutationId: mutation.id, ok: false, error: BUSY };
}

/** Whether the team switched something off for every business (features/sync/model.ts Switches). */
export async function switchedOff(db: Db, key: "registrations" | "offers" | "mitra" | "orders" | "signups") {
  const { rows } = await db.query("SELECT data FROM vm.row WHERE tbl = 'settings' AND id = $1", [SWITCHES_ID]);
  return rows[0]?.data?.[key] === false;
}

/** The areas open now, as the team last saved them: a server's copy can be some seconds old. */
async function openAreas(db: Db): Promise<Served> {
  const { rows } = await db.query("SELECT value FROM vm.platform_setting WHERE key = 'cities'");
  return (rows[0]?.value as Served | undefined) ?? FIRST_AREAS;
}

/** Tickets go only to people on the VyapaarMate team whose role answers them. */
async function requireTeammate(db: Db, accountId: string | null) {
  if (!accountId) return;
  const { rows } = await db.query("SELECT a.job, r.access FROM vm.account a LEFT JOIN vm.team_role r ON r.name = a.job WHERE a.id = $1 AND a.role = 'admin' AND a.disabled_at IS NULL", [accountId]);
  if (!rows.length) throw new MutationError("This person isn't on the VyapaarMate team any more.");
  if (!teamCan(accessOf(rows[0].job, rows[0].access), "ticket.reply")) throw new MutationError("This person's role doesn't answer tickets");
}

/** Photos a change points at must be finished uploads of this business (see server/media). */
function photoProblem(grant: Grant, mutation: Mutation, shopId: string) {
  const args = mutation.args as unknown as { photo?: unknown; patch?: Record<string, unknown> };
  const values: unknown[] = [];
  if (mutation.name === "item.add") values.push(args.photo);
  if (mutation.name === "item.update") values.push(args.patch?.photo);
  if (mutation.name === "shop.update") values.push(args.patch?.logo, args.patch?.cover, args.patch?.photos);
  const named = values.flat().filter((v) => typeof v === "string" && v);
  return named.length ? checkRefs(grant, shopId, named) : null;
}

const CUSTOMER_WORDS: Record<string, string> = {
  "order.accepted": "was accepted",
  "order.preparing": "is being prepared",
  "order.ready": "is ready",
  "order.delivered": "is done. Thank you!",
  "order.cancelled": "was cancelled"
};

/**
 * Work that follows a change (WhatsApp messages, push notifications), saved in the same
 * transaction so none is lost; the job runner sends it (server/jobs).
 */
/** The business a team action on the platform's records is about: a note on a shop, or a ticket's business. */
async function platformSubject(db: PoolClient, args: unknown): Promise<{ id: string; name: string } | null> {
  const a = (args ?? {}) as Record<string, unknown>;
  const ticketId = typeof a.ticketId === "string" ? a.ticketId : a.on === "ticket" && typeof a.ref === "string" ? a.ref : null;
  let id = a.on === "shop" && typeof a.ref === "string" ? a.ref : null;
  if (!id && ticketId) {
    const { rows } = await db.query<{ shop: string | null }>("SELECT COALESCE(data->>'aboutShop', data->>'shopId') AS shop FROM vm.row WHERE tbl = 'tickets' AND id = $1 LIMIT 1", [ticketId]);
    id = rows[0]?.shop ?? null;
  }
  if (!id || id === PLATFORM) return null;
  const { rows } = await db.query<{ name: string | null }>("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = $1", [id]);
  return rows[0]?.name ? { id, name: rows[0].name } : null;
}

async function queueFollowUps(db: PoolClient, draft: { kind: string; summary: string; changes: Change[] }, before: World, after: World, shopId: string): Promise<number> {
  let queued = 0;
  const job = (kind: string, payload: unknown, dedupe: string) => {
    queued += 1;
    kickJobs();
    return db.query("INSERT INTO vm.job (kind, shop_id, payload, dedupe) VALUES ($1, $2, $3, $4) ON CONFLICT (dedupe) DO NOTHING", [kind, shopId, JSON.stringify(payload), dedupe]);
  };
  // WhatsApp messages in one insert, so a campaign to a thousand customers is one query; a
  // scheduled one waits for its time.
  const sends = draft.changes.flatMap((change) => {
    const message = change.table === "messages" && change.op === "put" ? after.messages[change.id] : undefined;
    return message?.status === "QUEUED" ? [message] : [];
  });
  if (sends.length) {
    queued += sends.length;
    await db.query(
      `INSERT INTO vm.job (kind, shop_id, payload, dedupe, run_after)
       SELECT 'message.send', $1, jsonb_build_object('messageId', id), 'message.send:' || id, GREATEST(now(), to_timestamp(at / 1000.0))
         FROM unnest($2::text[], $3::bigint[]) AS s(id, at)
       ON CONFLICT (dedupe) DO NOTHING`,
      [shopId, sends.map((m) => m.id), sends.map((m) => m.sendAt ?? 0)]
    );
    if (sends.some((m) => !m.sendAt || m.sendAt <= Date.now())) kickJobs();
  }
  // Plans: a business gets its Founding 100 place, while places last, the day it registers (server/billing).
  if (draft.kind === "shop.registered") await job("billing.registered", { shopId }, `billing.registered:${shopId}`);
  if (draft.kind === "shop.approved") await job("billing.approved", { shopId }, `billing.approved:${shopId}`);
  // Support: the asker hears about the team's reply on their phone.
  if (draft.kind === "ticket.replied" && draft.summary.startsWith("Support replied")) {
    const ticketChange = draft.changes.find((c) => c.table === "tickets");
    const ticket = ticketChange ? after.tickets[ticketChange.id] : undefined;
    if (ticket) {
      const note = { title: "VyapaarMate support", body: `Reply on "${ticket.subject}"`, data: { kind: "support", ticketId: ticket.id } };
      const at = ticket.thread?.length ?? 0;
      if (ticket.account) await job("push.send", { to: { accountId: ticket.account }, ...note }, `push:support:${ticket.id}:${at}`);
      else if (ticket.phone) await job("push.send", { to: { phone: ticket.phone }, ...note }, `push:support:${ticket.id}:${at}`);
      else if (ticket.shopId) await job("push.send", { to: { shopStaff: ticket.shopId }, ...note }, `push:support:${ticket.id}:${at}`);
      // A complaint from the public form: the number typed on it hears the reply on WhatsApp.
      else if (ticket.contact) {
        const said = ticket.thread?.at(-1)?.text ?? "";
        await job("support.contact", { phone: ticket.contact, text: `Reply on your ticket ${ticket.id}: ${said}` }, `support.contact:${ticket.id}:${at}`);
      }
    }
  }
  // A suspension and its lifting reach the owner by push, WhatsApp and email, with the team's reason.
  if (draft.kind === "shop.suspended" || draft.kind === "shop.unsuspended") {
    const shop = after.shops[shopId];
    const at = shop?.suspended?.at ?? Date.now();
    const payload =
      draft.kind === "shop.suspended"
        ? { shopId, title: "VyapaarMate paused your shop", body: `${(shop?.suspended?.reason ?? "").replace(/[.\s]+$/, "")}. Customers can't order until the team reopens it; write to support to ask.`, url: "/console" }
        : { shopId, title: "Your shop can take orders again", body: "VyapaarMate lifted the pause. Open the shop from the counter when you are ready.", url: "/console" };
    await job("billing.notify", payload, `${draft.kind}:${shopId}:${at}`);
  }
  // A complaint the team acknowledged: the number typed on the form hears it on WhatsApp, with its ticket number.
  if (draft.kind === "case.acknowledged") {
    const id = draft.changes.find((c) => c.table === "cases")?.id;
    const ticket = id ? after.tickets[id] : undefined;
    if (ticket?.contact) {
      const what = ticket.type === "data" ? "request about your data" : "complaint";
      await job("support.contact", { phone: ticket.contact, text: `We got your ${what}, ticket ${ticket.id}, and are looking into it. We reply within 15 days at most.` }, `support.contact:${ticket.id}:ack`);
    }
  }
  // Support: a new ticket (a question, a chat Mitra handed over, a report, a dispute) reaches the team's inbox.
  if (draft.kind === "ticket.asked" || draft.kind === "ticket.opened" || draft.kind === "order.disputed") {
    for (const change of draft.changes) {
      const ticket = change.table === "tickets" && change.op === "put" ? after.tickets[change.id] : undefined;
      if (!ticket) continue;
      const shopName = ticket.shopId ? (after.shops[ticket.shopId]?.name ?? null) : null;
      const from = ticket.phone || ticket.account ? `${ticket.from}, a customer${shopName ? ` of ${shopName}` : ""}` : (shopName ?? ticket.from);
      await job("support.alert", { ticketId: ticket.id, subject: ticket.subject, from, priority: ticket.priority, reason: ticket.reason ? REASON_TITLE[ticket.reason].toLowerCase() : null }, `support.alert:${ticket.id}`);
    }
  }
  const orderChange = draft.changes.find((c) => c.table === "orders");
  const order = orderChange ? (after.orders[orderChange.id] ?? before.orders[orderChange.id]) : undefined;
  const shop = after.shops[shopId] ?? before.shops[shopId];
  if (!order || !shop) return queued;
  // The customer's own phones: those signed in to the account that placed it, else the number on it.
  const customer = order.account ? { accountId: order.account } : { phone: order.phone };
  // Orders made through VyapaarMate: their fees and the customer's record (server/billing/fees, server/trust).
  if (order.source === "app") {
    await job("fees.sync", { shopId, orderId: order.id }, `fees:${order.id}:${draft.kind}:${order.status}:${order.pay}:${order.disputed ? 1 : 0}`);
    const was = before.orders[order.id];
    // A number typed by someone signed in by email was never checked: it may not be theirs, so it earns no marks.
    if (order.phone && !order.typedPhone && shop.kind !== "clinic") {
      if (order.status === "DELIVERED" && was?.status !== "DELIVERED") await markOrder(db, order.phone, order.id, shopId, "done");
      if (draft.kind === "order.noshow") await markOrder(db, order.phone, order.id, shopId, "no_show");
      if (order.lateCancel && !was?.lateCancel) await markOrder(db, order.phone, order.id, shopId, "late_cancel");
      // Pay-at-counter orders placed and cancelled again and again (server/trust.ts).
      else if (draft.kind === "order.cancelled" && draft.summary.includes("by the customer") && was?.method === "CASH" && was.pay === "PENDING") await markOrder(db, order.phone, order.id, shopId, "cancel");
    }
    if (draft.kind === "order.disputed") await disputeMark(db, order.id);
  }
  // A cancelled order that was paid through the shop's gateway is refunded automatically.
  // (Cancelling a paid order marks it REFUNDED at once, so look at how it stood before.)
  const was = before.orders[order.id];
  if (order.status === "CANCELLED" && was && was.status !== "CANCELLED" && was.pay === "COMPLETED" && was.method === "ONLINE") {
    await job("payments.refundOrder", { orderId: order.id, reason: "Order cancelled" }, `refund-order:${order.id}`);
  }
  const amount = `₹${(order.total / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  if (draft.kind === "order.placed") {
    await job("push.send", { to: { shopStaff: shopId }, title: `New order #${order.token}`, body: `${order.customer}, ${amount}`, data: { kind: "order", orderId: order.id } }, `push:placed:${order.id}`);
  } else if (draft.kind === "order.cancelled" && draft.summary.includes("by the customer")) {
    await job("push.send", { to: { shopStaff: shopId }, title: `#${order.token} cancelled`, body: `${order.customer} cancelled their order.`, data: { kind: "order", orderId: order.id } }, `push:cancelled:${order.id}`);
  } else if (CUSTOMER_WORDS[draft.kind] && (order.account || order.phone)) {
    await job("push.send", { to: customer, title: shop.name, body: `Your order #${order.token} ${CUSTOMER_WORDS[draft.kind]}`, data: { kind: "order", key: order.publicToken } }, `push:${draft.kind}:${order.id}`);
  } else if (draft.kind === "payment.claimed") {
    // The customer says they paid: the shop's phones ring so someone checks the UPI app.
    const claim = order.claim;
    await job("push.send", { to: { shopStaff: shopId }, title: `#${order.token} says paid ${amount}`, body: `${order.customer}${claim?.ref ? `, UPI reference ending ${claim.ref.slice(-4)}` : ""}. Check your UPI app, then tap Received.`, data: { kind: "order", orderId: order.id } }, `push:claimed:${order.id}:${claim?.at ?? 0}`);
  } else if (draft.kind === "payment.received" && (order.account || order.phone)) {
    await job("push.send", { to: customer, title: shop.name, body: `${amount} received for order #${order.token}`, data: { kind: "order", key: order.publicToken } }, `push:paid:${order.id}`);
  }
  return queued;
}

/**
 * A change made by the server itself (a message delivered, a bank confirmation): written to the
 * rows and logged as an event like any other, so every device sees it live.
 */
export async function commitSystem(shopId: string, kind: string, summary: string, changes: Change[], by = "server") {
  return tx(async (db) => {
    await db.query("INSERT INTO vm.shop_head (shop_id) VALUES ($1) ON CONFLICT DO NOTHING", [shopId]);
    const head = await db.query("SELECT seq FROM vm.shop_head WHERE shop_id = $1 FOR UPDATE", [shopId]);
    const before = emptyWorld();
    const load = async (table: string, id: unknown) => {
      if (typeof id !== "string") return;
      const { rows } = await db.query("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = $1 AND id = $2", [table, id]);
      for (const row of rows) (before[row.tbl as Table] as Record<string, unknown>)[row.id] = row.data;
    };
    for (const change of changes) {
      await load(change.table, change.id);
      const row = (before[change.table] as unknown as Record<string, Record<string, unknown>>)[change.id];
      if (row?.customerId) await load("customers", row.customerId);
      if (row?.orderId) await load("orders", row.orderId);
    }
    // Patches to rows that are gone are dropped.
    const live = changes.filter((c) => c.op !== "patch" || (before[c.table] as Record<string, unknown>)[c.id]);
    if (!live.length) return null;
    const after = applyChanges(before, live);
    await writeRows(db, after, live, shopId);
    const seq = Number(head.rows[0].seq) + 1;
    await db.query(
      "INSERT INTO vm.event (shop_id, seq, id, kind, summary, changes, audience, at, by_device, mutation_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL)",
      [shopId, seq, uid(), kind, summary, JSON.stringify(live), JSON.stringify(live.map((c) => audienceOf(c, before, after))), Date.now(), by]
    );
    await db.query("UPDATE vm.shop_head SET seq = $2 WHERE shop_id = $1", [shopId, seq]);
    // A payment or refund the server applied (gateway, webhooks) moves the order's fees too.
    for (const c of live) {
      const o = c.table === "orders" ? (after.orders[c.id] as unknown as Record<string, unknown> | undefined) : undefined;
      if (o?.source === "app") {
        await db.query("INSERT INTO vm.job (kind, shop_id, payload, dedupe) VALUES ('fees.sync', $1, $2, $3) ON CONFLICT (dedupe) DO NOTHING", [shopId, JSON.stringify({ shopId, orderId: c.id }), `fees:${c.id}:${kind}:${o.status}:${o.pay}:sys${seq}`]);
      }
    }
    await db.query("SELECT pg_notify('vm_event', $1)", [notifyPayload(shopId, seq, live)]);
    return seq;
  });
}

// ---------- Reading ----------

export interface Scope {
  /** Businesses to load and follow: everyone gets the public menu, staff and admins everything. "*" (admins): all. */
  shops?: string[];
  /** Businesses by their link name (/s/<slug>). */
  slugs?: string[];
  /** The approved businesses whose reach covers `near` (the customer app's home and search). */
  directory?: boolean;
  /** Where the customer is, rounded to about 1 km (features/geo roundNear). No place, no directory. */
  near?: { lat: number; lng: number } | null;
  /** The signed-in customer's own orders, across businesses, and those businesses' menus. */
  mine?: boolean;
  /** Tracking links (public order tokens) held by this viewer. */
  tokens?: string[];
}

export interface SnapshotResult {
  world: World;
  heads: Record<string, number>;
  /** Order ids the tracking links opened, so later pulls include them. */
  orderIds: string[];
}

type RowRecord = { tbl: Table; id: string; shop_id: string; data: Record<string, unknown> };

/**
 * A business's public rows (shop, sections, items, offers) are the same for every customer, so each
 * instance keeps the last copy per business, keyed by the log position it was read at. A shop whose
 * link goes viral costs one read per change instead of one per visitor; any change moves the
 * position, so a stale menu is never served. The shops directory is kept for 15 seconds.
 */
const PUBLIC_ROWS = "SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl IN ('shops', 'categories', 'items', 'offers')";
const publicCache = new Map<string, { seq: number; rows: RowRecord[] }>();

async function publicRows(db: Db, shopId: string): Promise<RowRecord[]> {
  const { rows: head } = await db.query("SELECT seq FROM vm.shop_head WHERE shop_id = $1", [shopId]);
  const seq = head[0] ? Number(head[0].seq) : -1;
  const hit = publicCache.get(shopId);
  if (hit && hit.seq === seq) return hit.rows;
  const { rows } = await db.query(PUBLIC_ROWS, [shopId]);
  publicCache.delete(shopId);
  publicCache.set(shopId, { seq, rows: rows as RowRecord[] });
  if (publicCache.size > 300) publicCache.delete(publicCache.keys().next().value as string);
  return rows as RowRecord[];
}

/**
 * The approved businesses in the open areas whose reach covers a place in one of them (docs/reach.md): a
 * box of MAX_REACH_KM around it from the pin index, then each shop's own reach. A place outside the open
 * areas gets none; near an area's edge the rounded place gets the benefit and the device, which knows the
 * exact one, decides. Customers in the same ~1 km square share one answer for 15 seconds, so a whole town
 * opening the app costs a handful of queries.
 */
const nearCache = new Map<string, { at: number; rows: RowRecord[] }>();
async function directoryNear(db: Db, near: LatLng): Promise<RowRecord[]> {
  const here = roundNear(near);
  const { served } = platformFacts();
  if (!openIn(served, here, ROUNDING_KM)) return [];
  const key = `${here.lat},${here.lng}`;
  const hit = nearCache.get(key);
  const inAreas = (rows: RowRecord[]) => rows.filter((r) => openIn(served, r.data.geo as LatLng));
  if (hit && Date.now() - hit.at < 15_000) return inAreas(hit.rows);
  const span = MAX_REACH_KM + ROUNDING_KM;
  const dLat = span / 111;
  const dLng = span / (111 * Math.max(0.2, Math.cos((here.lat * Math.PI) / 180)));
  const { rows } = await db.query(
    `SELECT tbl, id, shop_id, data FROM vm.row
      WHERE tbl = 'shops' AND data->>'status' = 'APPROVED' AND data ? 'geo' AND jsonb_typeof(data->'geo') = 'object'
        AND jsonb_typeof(data->'suspended') IS DISTINCT FROM 'object'
        AND (data->'geo'->>'lat')::float8 BETWEEN $1 AND $2 AND (data->'geo'->>'lng')::float8 BETWEEN $3 AND $4`,
    [here.lat - dLat, here.lat + dLat, here.lng - dLng, here.lng + dLng]
  );
  const within = (rows as RowRecord[]).filter((r) => withinReach(r.data as { geo?: LatLng; reachKm?: number }, here, ROUNDING_KM));
  nearCache.delete(key);
  nearCache.set(key, { at: Date.now(), rows: within });
  if (nearCache.size > 2_000) nearCache.delete(nearCache.keys().next().value as string);
  return inAreas(within);
}

/** A shop's pin and reach, for deciding which live streams hear about it (cached 10 minutes). */
const reachCache = new Map<string, { at: number; geo: LatLng | null; reachKm?: number }>();
export async function shopReach(shopId: string): Promise<{ geo: LatLng | null; reachKm?: number }> {
  const hit = reachCache.get(shopId);
  if (hit && Date.now() - hit.at < 600_000) return hit;
  const [row] = await query<{ data: { geo?: LatLng | null; reachKm?: number } }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  const entry = { at: Date.now(), geo: row?.data.geo ?? null, reachKm: row?.data.reachKm };
  reachCache.set(shopId, entry);
  if (reachCache.size > 20_000) reachCache.delete(reachCache.keys().next().value as string);
  return entry;
}
/** A shop row change moved its pin or reach: forget the cached one. */
export function forgetReach(shopId: string) {
  reachCache.delete(shopId);
}

const RECENT_DAYS = 14;
/**
 * How much of a business's history a device loads at once. Lists further back (past orders,
 * reports) come from day totals and their own pages, so a busy shop's app opens as fast on day
 * 400 as on day 1.
 */
const CAPS_ONE = { orders: 4_000, payments: 4_000, messages: 3_000, customers: 4_000, tickets: 500 };
const CAPS_MANY = { orders: 200, payments: 200, messages: 50, customers: 100, tickets: 50 };
const BUDGET_ROWS = 40_000;
const MAX_ROWS = 60_000;

async function orderIdsForTokens(db: Db, tokens: string[]) {
  if (!tokens.length) return [];
  const { rows } = await db.query("SELECT id, shop_id FROM vm.row WHERE tbl = 'orders' AND data->>'publicToken' = ANY($1::text[])", [tokens.slice(0, 20)]);
  return rows as { id: string; shop_id: string }[];
}

/** Everything a viewer may see for the given scope, with each business's position in its log. */
export async function snapshot(grant: Grant, scope: Scope): Promise<SnapshotResult> {
  return tx(async (db) => {
    const world = emptyWorld();
    const heads: Record<string, number> = {};
    const follow = new Set<string>();
    const tracked = await orderIdsForTokens(db, scope.tokens ?? []);
    const orderIds = new Set([...(grant.orderIds ?? []), ...tracked.map((t) => t.id)]);
    const viewer: Grant = { ...grant, orderIds };
    const since = Date.now() - RECENT_DAYS * 86_400_000;
    const collected: RowRecord[] = [];
    const take = async (sql: string, values: unknown[]) => {
      const { rows } = await db.query(sql, values);
      collected.push(...(rows as RowRecord[]));
    };

    let shops = [...new Set(scope.shops ?? [])];
    if (scope.slugs?.length) {
      const { rows } = await db.query("SELECT id FROM vm.row WHERE tbl = 'shops' AND data->>'slug' = ANY($1::text[])", [scope.slugs.slice(0, 20)]);
      shops = [...new Set([...shops, ...rows.map((r) => r.id as string)])];
    }
    if (grant.role === "admin" && shops.includes("*")) {
      const { rows } = await db.query("SELECT shop_id FROM vm.shop_head");
      shops = rows.map((r) => r.shop_id as string);
    }
    // The platform's log first for the team, so its records are never trimmed with the rest.
    const list = shops.slice(0, grant.role === "admin" ? 5_000 : 20).sort((a, b) => Number(b === PLATFORM) - Number(a === PLATFORM));
    // One business gets its full working set; an admin looking across many gets a lighter one each.
    const caps = list.length > 20 ? CAPS_MANY : CAPS_ONE;
    // The team reads only the records their role sees; the rest is not even fetched.
    const team = grant.role === "admin";
    const sees = (table: Table) => !team || (table === "notes" ? ["shop", "ticket"].some((on) => teamSees(grant, table, { on })) : teamSees(grant, table));
    for (const shopId of list) {
      if (shopId === PLATFORM && team) {
        // The team's records and every open complaint, report and chat with support; closed ones for 90 days.
        follow.add(shopId);
        if (sees("tickets")) await take(
          `SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'tickets' AND (data->>'status' <> 'RESOLVED' OR (data->>'at')::bigint >= $2)
             ORDER BY (data->>'at')::bigint DESC LIMIT 3000`,
          [PLATFORM, Date.now() - 90 * 86_400_000]
        );
        await take(
          "SELECT tbl, id, shop_id, data FROM (SELECT tbl, id, shop_id, data, row_number() OVER (PARTITION BY tbl ORDER BY updated_at DESC) AS n FROM vm.row WHERE shop_id = $1 AND tbl = ANY($2::text[])) r WHERE n <= 5000",
          [PLATFORM, TEAM_TABLES.filter(sees)]
        );
        continue;
      }
      if (team || isStaffOf(grant, shopId)) {
        follow.add(shopId);
        await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl IN ('shops', 'categories', 'items', 'offers')", [shopId]);
        // Past the budget, further businesses load their public rows only; their logs still follow.
        if (collected.length > BUDGET_ROWS) continue;
        if (sees("orders")) {
          await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'orders' AND data->>'status' NOT IN ('DELIVERED', 'CANCELLED')", [shopId]);
          await take(
            `SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'orders' AND data->>'status' IN ('DELIVERED', 'CANCELLED')
               AND (data->>'createdAt')::bigint >= $2 ORDER BY (data->>'createdAt')::bigint DESC LIMIT $3`,
            [shopId, since, caps.orders]
          );
          await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'payments' AND (data->>'at')::bigint >= $2 ORDER BY (data->>'at')::bigint DESC LIMIT $3", [shopId, since, caps.payments]);
          await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'messages' AND (data->>'at')::bigint >= $2 ORDER BY (data->>'at')::bigint DESC LIMIT $3", [shopId, since, caps.messages]);
          await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'customers' ORDER BY (data->>'lastAt')::bigint DESC NULLS LAST LIMIT $2", [shopId, caps.customers]);
        }
        if (sees("tickets")) await take(
          "SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'tickets' ORDER BY (data->>'status' = 'RESOLVED'), (data->>'at')::bigint DESC NULLS LAST LIMIT $2",
          [shopId, caps.tickets]
        );
      } else {
        follow.add(shopId);
        collected.push(...(await publicRows(db, shopId)));
        // A customer's chats with support are in the platform's log. A device starts following it after
        // their first chat, from a head past that chat, so the chats come with the follow.
        if (shopId === PLATFORM) {
          if (grant.phone) await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'tickets' AND data->>'phone' = $2", [PLATFORM, grant.phone]);
          if (grant.accountId) await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE shop_id = $1 AND tbl = 'tickets' AND data->>'account' = $2", [PLATFORM, grant.accountId]);
        }
      }
    }
    if (scope.directory && scope.near && inIndia(scope.near)) collected.push(...(await directoryNear(db, scope.near)));
    const mineShops = new Set<string>();
    if (scope.mine && (grant.phone || grant.accountId)) {
      // By the phone they checked, and by the account (someone signed in with an email code has no phone).
      const before = collected.length;
      if (grant.phone) await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl IN ('orders', 'customers') AND data->>'phone' = $1", [grant.phone]);
      if (grant.accountId) {
        const seen = new Set(collected.slice(before).map((r) => r.id));
        const { rows } = await db.query("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = 'orders' AND data->>'account' = $1", [grant.accountId]);
        collected.push(...(rows as RowRecord[]).filter((r) => !seen.has(r.id)));
      }
      const mine = collected.slice(before);
      const orders = mine.filter((r) => r.tbl === "orders").map((r) => r.id);
      const customers = mine.filter((r) => r.tbl === "customers").map((r) => r.id);
      await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = 'payments' AND data->>'orderId' = ANY($1::text[])", [orders]);
      await take(
        "SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = 'messages' AND (data->>'customerId' = ANY($1::text[]) OR data->>'orderId' = ANY($2::text[])) AND (data->>'at')::bigint >= $3",
        [customers, orders, since]
      );
      const ticketsFrom = collected.length;
      if (grant.phone) await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = 'tickets' AND data->>'phone' = $1", [grant.phone]);
      if (grant.accountId) await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = 'tickets' AND data->>'account' = $1", [grant.accountId]);
      for (const row of mine) mineShops.add(row.shop_id);
      // Their tickets' logs too, so support's replies arrive live (a chat with support is in the platform's log).
      for (const row of collected.slice(ticketsFrom)) mineShops.add(row.shop_id);
    }
    if (tracked.length) {
      const ids = tracked.map((t) => t.id);
      await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = 'orders' AND id = ANY($1::text[])", [ids]);
      await take("SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl IN ('payments', 'messages') AND data->>'orderId' = ANY($1::text[])", [ids]);
      for (const t of tracked) mineShops.add(t.shop_id);
    }
    // Businesses of the viewer's own orders: their menu (for reordering) and their log.
    for (const shopId of mineShops) {
      if (follow.has(shopId)) continue;
      follow.add(shopId);
      collected.push(...(await publicRows(db, shopId)));
    }
    if (collected.length > MAX_ROWS) {
      // Never refuse to open the app: keep the rows read first (the business itself first) and log it.
      console.warn(`[sync] snapshot of ${collected.length} rows trimmed to ${MAX_ROWS}`);
      collected.splice(MAX_ROWS);
    }

    const index = new Map(collected.map((row) => [`${row.tbl}/${row.id}`, row.data]));
    for (const row of collected) {
      const shaped = shapeRow(viewer, row.tbl, row.shop_id, row.data, rowAudience(row, index));
      if (shaped) (world[row.tbl] as Record<string, unknown>)[row.id] = shaped;
    }
    if (follow.size) {
      const { rows } = await db.query("SELECT shop_id, seq FROM vm.shop_head WHERE shop_id = ANY($1::text[])", [[...follow]]);
      for (const id of follow) heads[id] = 0;
      for (const row of rows) heads[row.shop_id] = Number(row.seq);
    }
    const staffShops = [...follow].filter((id) => (team ? teamSees(grant, "history") : isStaffOf(grant, id)));
    if (staffShops.length) {
      const { rows } = await db.query("SELECT data FROM vm.day_stat WHERE shop_id = ANY($1::text[]) ORDER BY day", [staffShops]);
      // Each earlier day worked out from the orders themselves; stored totals only fill days without orders.
      world.history = mergeHistory(rows.map((r) => r.data as DayStat), await dayTotals(db, staffShops, Date.now()));
    }
    return { world, heads, orderIds: [...orderIds] };
  }, "REPEATABLE READ");
}

/** Who may see a stored row; payments and messages are matched to their order and customer among the rows read with them. */
function rowAudience(row: RowRecord, index: Map<string, Record<string, unknown>>): string {
  switch (row.tbl) {
    case "shops":
    case "categories":
    case "items":
    case "offers":
      return PUBLIC;
    case "orders":
      return orderAudience({ ...row.data, id: row.id });
    case "customers":
      return `p:${row.data.phone}`;
    case "payments": {
      const order = index.get(`orders/${row.data.orderId}`);
      return order ? orderAudience(order) : BUSINESS;
    }
    case "tickets":
      return ticketAudience(row.data);
    case "messages": {
      const customer = index.get(`customers/${row.data.customerId}`);
      const placed = row.data.orderId ? index.get(`orders/${row.data.orderId}`) : undefined;
      const order = row.data.orderId ? `o:${row.data.orderId}${placed?.account ? `|a:${placed.account}` : ""}` : "";
      if (customer) return order ? `p:${customer.phone}|${order}` : `p:${customer.phone}`;
      return order || BUSINESS;
    }
    default:
      return BUSINESS;
  }
}

export interface PullResult {
  /** Per business: the events this viewer may see after the cursor, and where the log now ends. */
  shops: Record<string, { events: SyncEvent[]; head: number; reset?: boolean; more?: boolean }>;
}

const PULL_LIMIT = 300;

/** Catches a viewer up on the businesses they follow. Events they may not see are skipped. */
export async function pull(grant: Grant, cursors: Record<string, number>): Promise<PullResult> {
  const ids = Object.keys(cursors).slice(0, grant.role === "admin" ? 5_000 : 40);
  const result: PullResult = { shops: {} };
  if (!ids.length) return result;
  const db = pool();
  const { rows: headRows } = await db.query("SELECT shop_id, seq, floor FROM vm.shop_head WHERE shop_id = ANY($1::text[])", [ids]);
  const heads = new Map(headRows.map((r) => [r.shop_id as string, { seq: Number(r.seq), floor: Number(r.floor) }]));
  const behind: { id: string; after: number }[] = [];
  for (const id of ids) {
    const after = Math.max(0, Math.floor(Number(cursors[id]) || 0));
    const head = heads.get(id) ?? { seq: 0, floor: 0 };
    if (after > head.seq || after < head.floor) result.shops[id] = { events: [], head: head.seq, reset: true };
    else if (after === head.seq) result.shops[id] = { events: [], head: head.seq };
    else behind.push({ id, after });
  }
  if (behind.length) {
    const { rows } = await db.query(
      `SELECT e.shop_id, e.seq, e.id, e.kind, e.summary, e.changes, e.audience, e.at, e.by_device, e.mutation_id
       FROM unnest($1::text[], $2::bigint[]) AS c(shop_id, after)
       CROSS JOIN LATERAL (
         SELECT * FROM vm.event e WHERE e.shop_id = c.shop_id AND e.seq > c.after ORDER BY e.seq LIMIT ${PULL_LIMIT}
       ) e`,
      [behind.map((b) => b.id), behind.map((b) => b.after)]
    );
    const byShop = new Map<string, typeof rows>();
    for (const row of rows) byShop.set(row.shop_id, [...(byShop.get(row.shop_id) ?? []), row]);
    for (const { id, after } of behind) {
      const list = byShop.get(id) ?? [];
      const head = heads.get(id)!.seq;
      if (!list.length || Number(list[0].seq) !== after + 1) {
        result.shops[id] = { events: [], head, reset: true };
        continue;
      }
      const last = Number(list[list.length - 1].seq);
      const events: SyncEvent[] = [];
      for (const row of list) {
        const event = shapeEvent(grant, row);
        if (event) events.push(event);
      }
      result.shops[id] = { events, head: last, more: last < head };
    }
  }
  return result;
}

export type EventRow = { shop_id: string; seq: string | number; id: string; kind: string; summary: string; changes: Change[]; audience: string[]; at: string | number; by_device: string; mutation_id: string | null };

/** One event as a viewer receives it, or null when nothing in it is theirs and they did not make it. */
export function shapeEvent(grant: Grant, row: EventRow): SyncEvent | null {
  // Someone on the team whose role sees all of the change gets it whole, like the business itself.
  const team = grant.role === "admin";
  const staff =
    isStaffOf(grant, row.shop_id) ||
    (team && row.changes.length > 0 && row.changes.every((c) => teamSees(grant, c.table, c.op === "put" ? (c.row as Record<string, unknown>) : undefined)));
  const changes: Change[] = [];
  let personal = staff;
  row.changes.forEach((change, index) => {
    const audience = row.audience[index] ?? BUSINESS;
    const shaped = shapeChange(grant, row.shop_id, change, audience);
    if (!shaped) return;
    changes.push(shaped);
    // The summary may name what a role doesn't see, so a teammate who got only part of a change gets no summary.
    if (audience !== PUBLIC && !team) personal = true;
  });
  const own = row.by_device === grant.device;
  if (!staff && !own && !changes.length) return null;
  personal ||= own;
  return {
    shopId: row.shop_id,
    seq: Number(row.seq),
    id: row.id,
    kind: row.kind,
    summary: personal ? row.summary : "",
    changes,
    at: Number(row.at),
    by: staff ? row.by_device : own ? row.by_device : "",
    mutationId: own || staff ? row.mutation_id : null
  };
}
