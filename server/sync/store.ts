import type { PoolClient } from "pg";
import { emptyWorld, istDay, IST_OFFSET_MS, type Change, type Mutation, type Table, type World } from "@/features/sync/model";
import type { Db } from "@/server/db";

/** Rows in vm.row, read into and written out of the shared World shape. */

export const TABLES: Table[] = ["shops", "categories", "items", "customers", "orders", "payments", "messages", "offers", "tickets", "notes", "cases", "incidents", "settings", "coupons", "deletions"];
/** The VyapaarMate team's own tables: always in the platform's log, read by the team only. */
export const TEAM_TABLES: Table[] = ["notes", "cases", "incidents", "settings", "coupons", "deletions"];
export const PLATFORM = "platform";

type Row = { tbl: Table; id: string; shop_id: string; data: Record<string, unknown> };

export function shopIdOf(table: Table, row: Record<string, unknown>): string {
  if (table === "shops") return String(row.id);
  return row.shopId ? String(row.shopId) : PLATFORM;
}

export function addRows(world: World, rows: Row[]) {
  for (const row of rows) (world[row.tbl] as Record<string, unknown>)[row.id] = row.data;
  return world;
}

async function rows(db: Db, sql: string, values: unknown[]): Promise<Row[]> {
  return (await db.query(sql, values)).rows as Row[];
}

export async function rowById(db: Db, table: Table, id: string) {
  const [row] = await rows(db, "SELECT tbl, id, shop_id, data FROM vm.row WHERE tbl = $1 AND id = $2", [table, id]);
  return row ?? null;
}

const SELECT = "SELECT tbl, id, shop_id, data FROM vm.row";

/** Start of today in India, as epoch ms. */
export function istDayStart(now: number) {
  const day = istDay(now);
  return Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS;
}

function slugOf(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/** Which business a change belongs to, read before locking it. */
export async function targetShop(db: Db, mutation: Mutation): Promise<string | null> {
  const args = mutation.args as unknown as Record<string, unknown>;
  switch (mutation.name) {
    case "shop.register":
      return `s_${mutation.id}`;
    case "order.status":
    case "order.cancel":
    case "order.rate":
    case "ticket.open":
    case "payment.record":
    case "payment.claim":
    case "payment.unconfirmed":
    case "order.noshow":
    case "order.dispute":
      return (await rowById(db, "orders", String(args.orderId)))?.shop_id ?? null;
    case "item.available":
    case "item.price":
    case "item.stock":
    case "item.update":
    case "item.remove":
    case "item.hide":
    case "item.unhide":
      return (await rowById(db, "items", String(args.itemId)))?.shop_id ?? null;
    case "category.update":
    case "category.remove":
      return (await rowById(db, "categories", String(args.categoryId)))?.shop_id ?? null;
    case "offer.active":
      return (await rowById(db, "offers", String(args.offerId)))?.shop_id ?? null;
    case "message.sent":
      return (await rowById(db, "messages", String(args.messageId)))?.shop_id ?? null;
    case "ticket.status":
    case "ticket.reply":
      return (await rowById(db, "tickets", String(args.ticketId)))?.shop_id ?? null;
    // A customer's chat with support is between them and VyapaarMate, in the platform's log.
    case "ticket.help":
    // The team's own records are too (they point at a business or ticket with `ref`).
    case "note.add":
    case "case.assign":
    case "case.ack":
    case "case.link":
    case "report.close":
    case "incident.start":
    case "incident.step":
    case "incident.note":
    case "incident.close":
    case "switch.set":
    case "coupon.add":
    case "coupon.active":
      return PLATFORM;
    default:
      return typeof args.shopId === "string" ? args.shopId : null;
  }
}

/**
 * Loads just the rows a change's rules read. Called with the business locked, so what is read
 * cannot change before the result is written.
 */
export async function loadFor(db: Db, mutation: Mutation, shopId: string, now: number, asker: { phone: string | null; accountId: string | null } = { phone: null, accountId: null }): Promise<World> {
  const world = emptyWorld();
  const args = mutation.args as unknown as Record<string, unknown>;
  const add = (list: Row[]) => addRows(world, list);
  const shop = () => rows(db, `${SELECT} WHERE tbl = 'shops' AND id = $1`, [shopId]).then(add);
  const tables = (names: Table[]) => rows(db, `${SELECT} WHERE shop_id = $1 AND tbl = ANY($2::text[])`, [shopId, names]).then(add);
  const order = async (orderId: string) => {
    add(await rows(db, `${SELECT} WHERE tbl = 'orders' AND id = $1 AND shop_id = $2`, [orderId, shopId]));
    const found = world.orders[orderId];
    if (!found) return;
    const itemIds = found.lines.map((line) => line.itemId);
    add(await rows(db, `${SELECT} WHERE tbl = 'items' AND id = ANY($1::text[]) AND shop_id = $2`, [itemIds, shopId]));
    add(await rows(db, `${SELECT} WHERE tbl = 'payments' AND data->>'orderId' = $1`, [orderId]));
    add(await rows(db, `${SELECT} WHERE tbl = 'customers' AND id = $1`, [found.customerId]));
  };

  // The next counter token only needs today's highest one, however many orders the day has had.
  const lastTokenToday = async () =>
    add(
      await rows(
        db,
        `${SELECT} WHERE tbl = 'orders' AND shop_id = $1 AND (data->>'createdAt')::bigint >= $2 ORDER BY (data->>'token')::int DESC LIMIT 1`,
        [shopId, istDayStart(now)]
      )
    );

  switch (mutation.name) {
    case "order.place": {
      await shop();
      const lines = (args.lines as { itemId: string }[]) ?? [];
      add(await rows(db, `${SELECT} WHERE tbl = 'items' AND id = ANY($1::text[]) AND shop_id = $2`, [lines.map((l) => l.itemId), shopId]));
      await tables(["offers"]);
      const phone = String((args.customer as { phone?: string })?.phone ?? "").replace(/\D/g, "").slice(-10);
      add(await rows(db, `${SELECT} WHERE tbl = 'customers' AND shop_id = $1 AND data->>'phone' = $2`, [shopId, phone]));
      // An offer's limit per customer counts this phone's earlier orders with the code.
      const code = String(args.offerCode ?? "").trim().toUpperCase();
      if (code) add(await rows(db, `${SELECT} WHERE tbl = 'orders' AND shop_id = $1 AND data->>'phone' = $2 AND data->>'offerCode' = $3`, [shopId, phone, code]));
      await lastTokenToday();
      break;
    }
    case "order.counter": {
      await shop();
      const lines = (args.lines as { itemId: string }[]) ?? [];
      add(await rows(db, `${SELECT} WHERE tbl = 'items' AND id = ANY($1::text[]) AND shop_id = $2`, [lines.map((l) => l.itemId), shopId]));
      const phone = String((args.customer as { phone?: string } | null)?.phone ?? "").replace(/\D/g, "").slice(-10);
      if (phone) add(await rows(db, `${SELECT} WHERE tbl = 'customers' AND shop_id = $1 AND data->>'phone' = $2`, [shopId, phone]));
      await lastTokenToday();
      break;
    }
    case "order.status":
    case "order.cancel":
    case "order.rate":
    case "ticket.open":
    case "payment.record":
    case "payment.claim":
    case "payment.unconfirmed":
    case "order.noshow":
    case "order.dispute":
      await shop();
      await order(String(args.orderId));
      break;
    case "item.available":
    case "item.price":
    case "item.stock":
    case "item.remove":
    case "item.hide":
    case "item.unhide":
      await shop();
      add(await rows(db, `${SELECT} WHERE tbl = 'items' AND id = $1`, [String(args.itemId)]));
      break;
    case "note.add":
      add(await rows(db, `${SELECT} WHERE tbl = $1 AND id = $2`, [args.on === "shop" ? "shops" : "tickets", String(args.ref)]));
      break;
    case "case.assign":
    case "case.ack":
    case "case.link":
    case "report.close":
      // The ticket (in any log) and the team's record of it.
      add(await rows(db, `${SELECT} WHERE (tbl = 'tickets' OR tbl = 'cases') AND id = $1`, [String(args.ticketId)]));
      if (mutation.name === "case.link" && args.orderId) add(await rows(db, `${SELECT} WHERE tbl = 'orders' AND id = $1`, [String(args.orderId)]));
      break;
    case "incident.start":
    case "incident.step":
    case "incident.note":
    case "incident.close":
      add(await rows(db, `${SELECT} WHERE shop_id = $1 AND tbl = 'incidents'`, [PLATFORM]));
      break;
    case "switch.set":
      add(await rows(db, `${SELECT} WHERE tbl = 'settings' AND id = $1`, ["switches"]));
      break;
    case "coupon.add":
    case "coupon.active":
      add(await rows(db, `${SELECT} WHERE tbl = 'coupons' AND id = $1`, [String(args.code ?? "").toUpperCase()]));
      break;
    case "item.add":
    case "item.update":
      await shop();
      await tables(["categories", "items"]);
      break;
    case "category.add":
    case "category.update":
    case "category.order":
    case "category.remove":
      await shop();
      await tables(["categories", "items"]);
      break;
    case "shop.register": {
      const slug = slugOf(String(args.name ?? ""));
      add(await rows(db, `${SELECT} WHERE tbl = 'shops' AND data->>'slug' = $1`, [slug]));
      break;
    }
    case "offer.active":
    case "offer.add":
      await shop();
      await tables(["offers"]);
      break;
    case "message.remind":
      await shop();
      add(await rows(db, `${SELECT} WHERE tbl = 'customers' AND id = $1 AND shop_id = $2`, [String(args.customerId), shopId]));
      break;
    case "message.sent":
      await shop();
      add(await rows(db, `${SELECT} WHERE tbl = 'messages' AND id = $1 AND shop_id = $2`, [String(args.messageId), shopId]));
      break;
    case "campaign.send":
      // Only customers who agreed to offers can be in a campaign.
      await shop();
      add(await rows(db, `${SELECT} WHERE tbl = 'customers' AND shop_id = $1 AND (data->>'offers')::boolean IS TRUE`, [shopId]));
      break;
    case "campaign.cancel":
      await shop();
      add(await rows(db, `${SELECT} WHERE tbl = 'messages' AND shop_id = $1 AND data->>'campaignId' = $2 AND data->>'status' = 'QUEUED'`, [shopId, String(args.campaignId)]));
      break;
    case "ticket.help":
      // The order it is about (any business), and the asker's open chats with support (at most 3).
      if (args.orderId) add(await rows(db, `${SELECT} WHERE tbl = 'orders' AND id = $1`, [String(args.orderId)]));
      add(
        await rows(
          db,
          `${SELECT} WHERE tbl = 'tickets' AND shop_id = $1 AND data->>'status' <> 'RESOLVED' AND (($2::text IS NOT NULL AND data->>'phone' = $2) OR ($3::text IS NOT NULL AND data->>'account' = $3))`,
          [PLATFORM, asker.phone, asker.accountId]
        )
      );
      break;
    case "ticket.status":
    case "ticket.reply":
      add(await rows(db, `${SELECT} WHERE tbl = 'tickets' AND id = $1`, [String(args.ticketId)]));
      if (shopId !== PLATFORM) await shop();
      break;
    default:
      await shop();
  }
  return world;
}

/** Writes the rows a change touched, as they are after it. */
export async function writeRows(db: PoolClient, after: World, changes: Change[], shopId: string) {
  const seen = new Set<string>();
  const upserts: { tbl: Table; id: string; shop: string; data: unknown }[] = [];
  const deletes: { tbl: Table; id: string }[] = [];
  for (const change of changes) {
    const key = `${change.table}/${change.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const row = (after[change.table] as unknown as Record<string, Record<string, unknown>>)[change.id];
    if (!row) {
      deletes.push({ tbl: change.table, id: change.id });
      continue;
    }
    const owner = shopIdOf(change.table, row);
    if (owner !== shopId) throw new Error(`A change for ${shopId} tried to write ${key} of ${owner}.`);
    upserts.push({ tbl: change.table, id: change.id, shop: owner, data: row });
  }
  if (upserts.length) {
    await db.query(
      `INSERT INTO vm.row (tbl, id, shop_id, data)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::jsonb[])
       ON CONFLICT (tbl, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [upserts.map((u) => u.tbl), upserts.map((u) => u.id), upserts.map((u) => u.shop), upserts.map((u) => JSON.stringify(u.data))]
    );
  }
  for (const row of deletes) await db.query("DELETE FROM vm.row WHERE tbl = $1 AND id = $2 AND shop_id = $3", [row.tbl, row.id, shopId]);
}
