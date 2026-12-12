import type { PoolClient } from "pg";
import { judge, type TrustRecord } from "@/features/billing/trust";
import { query } from "@/server/db";

export type { TrustRecord };

/**
 * Whether a customer may order and pay at the counter, from what they did with such orders at any
 * shop on VyapaarMate, keyed by their verified phone (docs/fees-and-trust.md):
 * - a missed order (marked not collected 30 minutes after it was ready, or a booking 15 minutes
 *   after its time) is a strike; two late cancels count as one, and so do three pay-at-counter
 *   orders the customer cancelled before the shop accepted them (database update 0013);
 * - one strike in 90 days is forgiven (anyone can miss once);
 * - two or more mean paying by UPI when ordering, until three orders after the last strike were
 *   collected, or the 90 days pass;
 * - a strike the customer disputes ("I collected it") doesn't count while the team looks;
 * - clinics never add strikes, and never refuse a patient because of them.
 */

const WINDOW_DAYS = 90;

export async function trustOf(phone: string | null | undefined, db?: PoolClient): Promise<TrustRecord> {
  if (!phone) return { strikes: 0, doneSince: 0, payAtCounter: false };
  const run = db ? (sql: string, p: unknown[]) => db.query(sql, p).then((r) => r.rows) : (sql: string, p: unknown[]) => query(sql, p);
  const rows = (await run(
    `SELECT kind, created_at FROM vm.customer_mark WHERE phone = $1 AND NOT disputed AND created_at > now() - make_interval(days => $2) ORDER BY created_at`,
    [phone, WINDOW_DAYS]
  ).catch(() => [])) as { kind: string; created_at: Date }[];
  return judge(rows.map((r) => ({ kind: r.kind, at: new Date(r.created_at).getTime() })));
}

/** Records what happened to an order the customer made through VyapaarMate. */
export async function markOrder(db: PoolClient, phone: string, orderId: string, shopId: string, kind: "done" | "no_show" | "late_cancel" | "cancel") {
  if (!phone) return;
  await guarded(db, "INSERT INTO vm.customer_mark (phone, order_id, shop_id, kind) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [phone, orderId, shopId, kind]);
}

/** The customer says they collected it: the strike stops counting while the team looks. */
export async function disputeMark(db: PoolClient, orderId: string) {
  await guarded(db, "UPDATE vm.customer_mark SET disputed = true WHERE order_id = $1 AND kind = 'no_show'", [orderId]);
}

/**
 * Runs inside the order's own transaction behind a savepoint: if the record can't be written (for
 * example, the code went live before the database update 0011), the order still goes through.
 */
async function guarded(db: PoolClient, sql: string, params: unknown[]) {
  await db.query("SAVEPOINT vm_mark");
  try {
    await db.query(sql, params);
    await db.query("RELEASE SAVEPOINT vm_mark");
  } catch (error) {
    await db.query("ROLLBACK TO SAVEPOINT vm_mark");
    console.error("[trust] mark not saved", (error as Error).message);
  }
}
