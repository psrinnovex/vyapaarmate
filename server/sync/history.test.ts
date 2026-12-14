/**
 * The server's day totals against a local Postgres: they must equal features/mitra/days.ts dayOf
 * on the same orders, to the paisa. Run with VM_DATABASE_URL set to a local database; skipped
 * otherwise. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool } from "../db";
import { dayTotals, HISTORY_DAYS } from "./history";
import { snapshot } from "./service";
import { dayOf } from "@/features/mitra/days";
import { istDay, type Order, type Payment } from "@/features/sync/model";
import type { Grant } from "./visibility";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const DAY = 86_400_000;
const SHOP = "s_hist";
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };

/** India time on a day `back` days ago, at hh:mm. */
const at = (now: number, back: number, hh: number, mm: number) => Date.parse(`${istDay(now - back * DAY)}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+05:30`);

let seq = 0;
function order(createdAt: number, part: Partial<Order> = {}): Order {
  seq += 1;
  return {
    id: `o_hist${seq}`,
    shopId: SHOP,
    token: seq,
    publicToken: `ph${seq}`,
    customerId: `c_${seq % 3}`,
    customer: "Test",
    phone: "",
    type: "PICKUP",
    lines: [
      { itemId: "i_1", name: "Masala dosa", qty: 2, price: 6000 },
      { itemId: "i_2", name: "Filter coffee", qty: 1, price: 2500 }
    ],
    subtotal: 14500,
    discount: 0,
    gst: 0,
    deliveryFee: 0,
    total: 14500,
    offerCode: "",
    status: "DELIVERED",
    pay: "COMPLETED",
    method: "UPI",
    note: "",
    slot: null,
    steps: [],
    cancelReason: "",
    createdAt,
    updatedAt: createdAt,
    ...part
  };
}

test("the days sent cover last month and the month before it, on any day of the year", () => {
  // "Sales last month" is compared with the month before, so both must be whole on every day.
  for (let t = Date.parse("2024-01-01T12:00:00+05:30"); t < Date.parse("2029-01-01T12:00:00+05:30"); t += DAY) {
    const today = istDay(t);
    const [y, m] = today.split("-").map(Number);
    const monthBeforeLast = new Date(Date.UTC(y, m - 3, 1)).toISOString().slice(0, 10);
    const oldest = istDay(t - HISTORY_DAYS * DAY);
    assert.ok(oldest <= monthBeforeLast, `${today}: history starts ${oldest}, the month before last starts ${monthBeforeLast}`);
  }
});

describe("day totals", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  const now = Date.now();
  const orders: Order[] = [];
  const payments: Payment[] = [];

  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    orders.push(
      order(at(now, 1, 8, 15)),
      order(at(now, 1, 8, 40), { platformFee: 300, total: 14800, offerCode: "DOSA10", discount: 1450, customerId: "" }),
      order(at(now, 1, 23, 59), { customerId: "" }),
      order(at(now, 1, 9, 5), { status: "CANCELLED", cancelReason: "Customer changed plans" }),
      order(at(now, 2, 0, 1), { rating: { stars: 4, tags: [], note: "", at: now }, lines: [{ itemId: "i_3", name: "Idli (2)", qty: 3, price: 4000 }], total: 12000 }),
      order(at(now, 2, 13, 30), { rating: { stars: 2, tags: [], note: "", at: now }, method: "CASH" }),
      order(at(now, 9, 19, 0), { pay: "REFUNDED", status: "CANCELLED" }),
      order(at(now, 40, 12, 0)),
      // Too old for the history, and today (the device has today live).
      order(at(now, HISTORY_DAYS + 2, 12, 0)),
      order(at(now, 0, 0, 30))
    );
    for (const o of orders.filter((x) => x.pay !== "PENDING")) {
      payments.push({ id: `p_${o.id}`, shopId: SHOP, orderId: o.id, token: o.token, amount: o.total, method: o.method, status: o.pay === "REFUNDED" ? "REFUNDED" : "COMPLETED", ref: "", payer: "", at: o.createdAt + 60_000 });
    }
    const rows = [...orders.map((o) => ["orders", o.id, o]), ...payments.map((p) => ["payments", p.id, p])] as [string, string, object][];
    await pool().query("INSERT INTO vm.row (tbl, id, shop_id, data) SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::jsonb[])", [
      rows.map((r) => r[0]),
      rows.map((r) => r[1]),
      rows.map(() => SHOP),
      rows.map((r) => JSON.stringify(r[2]))
    ]);
  });
  after(() => pool().end());

  test("equal dayOf on the same orders, every day, to the paisa", async () => {
    const got = await dayTotals(pool(), [SHOP], now);
    const days = [...new Set(got.map((d) => d.day))].sort();
    assert.deepEqual(days, [1, 2, 9, 40].map((b) => istDay(now - b * DAY)).sort(), "today and days over the limit are left out");
    for (const d of got) assert.deepEqual(d, dayOf(SHOP, d.day, orders, payments), d.day);
    const yesterday = got.find((d) => d.day === istDay(now - DAY))!;
    assert.equal(yesterday.orders, 3);
    assert.equal(yesterday.sales, 14500 * 3, "the handling fee is not the shop's sale");
    assert.equal(yesterday.cancelled, 1);
    assert.equal(yesterday.customers, 3, "one known customer and two bills without a number");
    assert.equal(yesterday.hours[23], 1, "an order at 11:59 pm India time stays on its day");
    // The 11:59 pm order was paid a minute later, after midnight: that money is today's.
    assert.deepEqual(yesterday.paid, { UPI: 14500 + 14800 + 14500 }, "a cancelled order's payment still counts until it is refunded");
  });

  test("the owner's snapshot carries them, a customer's does not", async () => {
    await pool().query("UPDATE vm.row SET shop_id = 's_sai' WHERE shop_id = $1", [SHOP]);
    await pool().query("UPDATE vm.row SET data = jsonb_set(data, '{shopId}', '\"s_sai\"') WHERE id LIKE 'o_hist%' OR id LIKE 'p_o_hist%'");
    const mine = await snapshot(owner, { shops: ["s_sai"] });
    const day = mine.world.history.find((d) => d.shopId === "s_sai" && d.day === istDay(now - 40 * DAY));
    assert.ok(day && day.orders === 1 && day.items?.length === 2, "a day from 40 days back, worked out from orders");
    const theirs = await snapshot({ accountId: "a_x", role: "customer", shopId: null, phone: "9123456780", device: "x" }, { shops: ["s_sai"] });
    assert.equal(theirs.world.history.length, 0);
  });
});
