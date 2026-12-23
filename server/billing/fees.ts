import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { BUSINESS_FEE, LOW_BALANCE_ORDERS, WELCOME_CREDIT, ordersLeft, owes, shouldPause, type FeeState } from "@/features/billing/fees";
import { rupees } from "@/features/billing/plans";
import type { Order } from "@/features/sync/model";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { recordShopAudit } from "@/server/admin/audit";
import { requireTeamAction } from "@/server/admin/roles";
import { paymentsOpen } from "@/server/payments/provider";
import { commitSystem } from "@/server/sync/service";
import { teamCan } from "@/features/team";
import { accessIn, type Grant } from "@/server/sync/visibility";

/**
 * Per-order fees from each business's prepaid VyapaarMate balance (features/billing/fees,
 * docs/fees-and-trust.md). An order made through VyapaarMate takes the customer's handling fee
 * (which the shop took with the order) and the business fee, once, when it completes: handed over,
 * or paid. A refund gives both back; cancelled and not-collected orders never take anything, unless
 * the customer says they did collect it (then it is taken while the team looks into it).
 * The balance, the orders still open and whether online orders are paused ride on the shop row,
 * so the owner sees them change live. All money moves in one transaction per order.
 */

const newId = () => `fl_${randomBytes(8).toString("hex")}`;

interface Account {
  shop_id: string;
  balance_paise: number;
  open_orders: number;
  paused: boolean;
  warned: string | null;
}

/** The business's account, locked for this transaction; a new one starts with the welcome credit. */
async function account(db: PoolClient, shopId: string): Promise<Account> {
  const made = await db.query("INSERT INTO vm.fee_account (shop_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING shop_id", [shopId]);
  if (made.rows.length && WELCOME_CREDIT > 0) {
    const credit = await db.query(
      "INSERT INTO vm.fee_ledger (id, shop_id, kind, amount_paise, note) VALUES ($1, $2, 'welcome', $3, 'Welcome credit') ON CONFLICT DO NOTHING RETURNING id",
      [newId(), shopId, WELCOME_CREDIT]
    );
    if (credit.rows.length) await db.query("UPDATE vm.fee_account SET balance_paise = balance_paise + $2 WHERE shop_id = $1", [shopId, WELCOME_CREDIT]);
  }
  const { rows } = await db.query<Account>("SELECT * FROM vm.fee_account WHERE shop_id = $1 FOR UPDATE", [shopId]);
  return rows[0];
}

/** What an order takes from the balance: the customer's handling fee and the business fee. */
export const orderFees = (order: Pick<Order, "platformFee">) => ({ customer: order.platformFee ?? 0, business: BUSINESS_FEE });

async function openOrders(db: PoolClient, shopId: string) {
  const { rows } = await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM vm.row WHERE tbl = 'orders' AND shop_id = $1 AND data->>'status' NOT IN ('DELIVERED', 'CANCELLED') AND data->>'source' = 'app' AND coalesce(data->>'pay', '') <> 'COMPLETED'",
    [shopId]
  );
  return rows[0]?.n ?? 0;
}

/** Puts the account on the shop row (live for the owner) and tells the owner when it runs low. */
export async function publish(shopId: string) {
  // Read the account as it is now, so two jobs finishing out of order never show an older balance.
  const [acc] = await query<Account>("SELECT * FROM vm.fee_account WHERE shop_id = $1", [shopId]);
  if (!acc) return;
  const state: FeeState = { balance: acc.balance_paise, open: acc.open_orders, paused: acc.paused };
  const warned = acc.warned;
  const [row] = await query<{ data: { fees?: FeeState | null; name?: string } }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  if (!row) return;
  const was = row.data.fees ?? null;
  if (!was || was.balance !== state.balance || was.open !== state.open || was.paused !== state.paused) {
    await commitSystem(shopId, "shop.fees", state.paused ? "Online orders paused: top up the VyapaarMate balance" : `VyapaarMate balance ${rupees(state.balance)}`, [{ table: "shops", op: "patch", id: shopId, patch: { fees: state } }], "billing");
  }
  // One message per state: low, then paused; cleared by a top-up.
  const left = ordersLeft(state);
  const level = state.paused ? "paused" : left < LOW_BALANCE_ORDERS ? "low" : null;
  if (level && level !== warned) {
    const { notifyOwner } = await import("./service");
    await notifyOwner(
      shopId,
      level === "paused" ? "Online orders are paused" : "VyapaarMate balance is low",
      level === "paused"
        ? `Your balance is ${rupees(state.balance)}. Top up from Money to take orders through VyapaarMate again. Counter bills keep working.`
        : `${rupees(state.balance)} left, about ${left} more online orders. Top up from Money so orders don't pause.`
    );
  }
  if (level !== warned) await query("UPDATE vm.fee_account SET warned = $2 WHERE shop_id = $1", [shopId, level]);
}

/** Charges or gives back one order's fees, then refreshes the balance on the shop row. Safe to repeat. */
export async function syncOrderFees(shopId: string, orderId: string | null) {
  const result = await tx(async (db) => {
    const acc = await account(db, shopId);
    let balance = acc.balance_paise;
    if (orderId) {
      const { rows } = await db.query<{ data: Order }>("SELECT data FROM vm.row WHERE tbl = 'orders' AND id = $1 AND shop_id = $2", [orderId, shopId]);
      const order = rows[0]?.data;
      if (order) {
        const done = await db.query<{ kind: string }>("SELECT kind FROM vm.fee_ledger WHERE order_id = $1", [orderId]);
        const charged = done.rows.some((r) => r.kind === "order");
        const reversed = done.rows.some((r) => r.kind === "reversal");
        const fee = orderFees(order);
        const amount = fee.customer + fee.business;
        if (owes(order) && !charged) {
          await db.query(
            "INSERT INTO vm.fee_ledger (id, shop_id, order_id, kind, amount_paise, customer_paise, business_paise, token, note) VALUES ($1,$2,$3,'order',$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING",
            [newId(), shopId, orderId, -amount, fee.customer, fee.business, order.token, order.disputed ? "Customer says collected" : null]
          );
          balance -= amount;
        } else if (!owes(order) && charged && !reversed) {
          await db.query(
            "INSERT INTO vm.fee_ledger (id, shop_id, order_id, kind, amount_paise, customer_paise, business_paise, token, note) VALUES ($1,$2,$3,'reversal',$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING",
            [newId(), shopId, orderId, amount, fee.customer, fee.business, order.token, order.pay === "REFUNDED" ? "Refunded" : "Cancelled"]
          );
          balance += amount;
        }
      }
    }
    const open = await openOrders(db, shopId);
    const state: FeeState = { balance, open, paused: shouldPause({ balance, open }) };
    await db.query("UPDATE vm.fee_account SET balance_paise = $2, open_orders = $3, paused = $4, updated_at = now() WHERE shop_id = $1", [shopId, balance, open, state.paused]);
    return { state, warned: acc.warned };
  });
  await publish(shopId);
  return result.state;
}

/** Money added to a balance (a top-up the team recorded, or an adjustment). */
export async function addToBalance(shopId: string, amountPaise: number, kind: "topup" | "adjust", note: string | null, ref: string | null, by: string | null) {
  const result = await tx((db) => credit(db, shopId, amountPaise, kind, note, ref, by));
  await publish(shopId);
  return result;
}

/** Adds to a balance inside the caller's transaction (a top-up paid online is marked paid in the same one). Call publish after. */
export async function credit(db: PoolClient, shopId: string, amountPaise: number, kind: "topup" | "adjust", note: string | null, ref: string | null, by: string | null) {
  const acc = await account(db, shopId);
  await db.query("INSERT INTO vm.fee_ledger (id, shop_id, kind, amount_paise, note, ref, by_account) VALUES ($1,$2,$3,$4,$5,$6,$7)", [newId(), shopId, kind, amountPaise, note, ref, by]);
  const balance = acc.balance_paise + amountPaise;
  const open = await openOrders(db, shopId);
  const state: FeeState = { balance, open, paused: shouldPause({ balance, open }) };
  await db.query("UPDATE vm.fee_account SET balance_paise = $2, open_orders = $3, paused = $4, warned = CASE WHEN $4 THEN warned ELSE NULL END, updated_at = now() WHERE shop_id = $1", [shopId, balance, open, state.paused]);
  return state;
}

/** The team corrects a balance (a wrongly charged order after a dispute, goodwill). Logged with who did it. */
export async function adjustBalance(grant: Grant, shopId: string, amountPaise: number, note: string) {
  requireTeamAction(grant, "fees.adjust");
  if (!amountPaise || Math.abs(amountPaise) > 5_000_000) throw new HttpError(400, "Enter an amount up to ₹50,000.");
  const [shop] = await query("SELECT 1 FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  if (!shop) throw new HttpError(404, "No such business.");
  const result = await addToBalance(shopId, amountPaise, "adjust", note.trim().slice(0, 200), null, grant.accountId);
  await recordShopAudit(grant, "billing", `Changed the order fees balance by ${amountPaise > 0 ? "+" : "-"}₹${(Math.abs(amountPaise) / 100).toLocaleString("en-IN")}: ${note.trim().slice(0, 120)}`, shopId);
  return result;
}

/** The balance and its latest entries, for the owner (Money) or the team. */
export async function feeSummary(grant: Grant, shopId: string) {
  if (!(teamCan(accessIn(grant), "billing.see") || ((grant.role === "owner" || grant.role === "staff") && grant.shopId === shopId))) throw new HttpError(403, "Only this business can see its balance.");
  const state = await syncOrderFees(shopId, null);
  const entries = await query<{ kind: string; amount_paise: number; customer_paise: number; business_paise: number; token: number | null; note: string | null; ref: string | null; created_at: Date }>(
    "SELECT kind, amount_paise, customer_paise, business_paise, token, note, ref, created_at FROM vm.fee_ledger WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 60",
    [shopId]
  );
  const [month] = await query<{ orders: number; customer: number; business: number }>(
    `SELECT count(*) FILTER (WHERE kind = 'order')::int - count(*) FILTER (WHERE kind = 'reversal')::int AS orders,
            coalesce(sum(CASE WHEN kind = 'order' THEN customer_paise WHEN kind = 'reversal' THEN -customer_paise END), 0)::int AS customer,
            coalesce(sum(CASE WHEN kind = 'order' THEN business_paise WHEN kind = 'reversal' THEN -business_paise END), 0)::int AS business
       FROM vm.fee_ledger WHERE shop_id = $1 AND created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`,
    [shopId]
  );
  const { ownerPayee, claimOnShop } = await import("./direct");
  return {
    ...state,
    payee: ownerPayee(),
    // Top-ups by UPI or card on the gateway's page, added the moment the payment goes through (only the owner pays).
    online: grant.role === "owner" && paymentsOpen(),
    claim: await claimOnShop(shopId),
    ordersLeft: ordersLeft(state),
    thisMonth: month ?? { orders: 0, customer: 0, business: 0 },
    entries: entries.map((e) => ({ kind: e.kind, amount: e.amount_paise, customer: e.customer_paise, business: e.business_paise, token: e.token, note: e.note, ref: e.ref, at: new Date(e.created_at).getTime() }))
  };
}

/** The team's view: fees taken this month and businesses running low or paused. */
export async function feesAdmin() {
  const [month] = await query<{ orders: number; customer: number; business: number }>(
    `SELECT count(*) FILTER (WHERE kind = 'order')::int - count(*) FILTER (WHERE kind = 'reversal')::int AS orders,
            coalesce(sum(CASE WHEN kind = 'order' THEN customer_paise WHEN kind = 'reversal' THEN -customer_paise END), 0)::int AS customer,
            coalesce(sum(CASE WHEN kind = 'order' THEN business_paise WHEN kind = 'reversal' THEN -business_paise END), 0)::int AS business
       FROM vm.fee_ledger WHERE created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`
  ).catch(() => [{ orders: 0, customer: 0, business: 0 }]);
  const low = await query<{ shop_id: string; name: string | null; phone: string | null; balance_paise: number; open_orders: number; paused: boolean }>(
    `SELECT a.shop_id, r.data->>'name' AS name, r.data->>'phone' AS phone, a.balance_paise, a.open_orders, a.paused
       FROM vm.fee_account a LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = a.shop_id
      ORDER BY a.paused DESC, a.balance_paise - a.open_orders * 1500 ASC LIMIT 200`
  ).catch(() => []);
  return {
    thisMonth: month ?? { orders: 0, customer: 0, business: 0 },
    accounts: low.map((a) => ({ shopId: a.shop_id, shop: a.name ?? a.shop_id, phone: a.phone, balance: a.balance_paise, open: a.open_orders, paused: a.paused, left: ordersLeft({ balance: a.balance_paise, open: a.open_orders }) }))
  };
}
