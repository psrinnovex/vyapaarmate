import { test } from "node:test";
import assert from "node:assert/strict";
import { escposRaster } from "./escpos";
import { amountInWords, kitchenTicket, shopBill, upiPayLink, type PrintLine } from "./receipt";
import type { Order, Shop } from "@/features/sync/model";

const shop = { id: "s", name: "Sri Sai Tiffins", local: "శ్రీ సాయి టిఫిన్స్", script: "te", address: "Benz Circle", area: "Benz Circle", city: "Vijayawada", phone: "9876543210", gstin: "37ABCDE1234F1Z5", fssai: "12345678901234", upi: "srisai@okaxis", gstBps: 500, kind: "tiffin" } as unknown as Shop;
const order = {
  id: "o_1", shopId: "s", token: 118, publicToken: "abcd1234efgh", customer: "Walk-in", phone: "", type: "PICKUP",
  lines: [{ itemId: "i1", name: "Medu vada (2)", qty: 2, price: 4500 }, { itemId: "i2", name: "Filter coffee", qty: 1, price: 2500 }],
  subtotal: 11500, discount: 1000, gst: 525, deliveryFee: 0, total: 11025, offerCode: "", status: "DELIVERED", pay: "PENDING", method: "CASH", note: "", slot: null, steps: [], cancelReason: "", createdAt: Date.parse("2026-12-12T06:00:00Z"), updatedAt: 0
} as unknown as Order;

test("amounts in words use the Indian system", () => {
  assert.equal(amountInWords(11025), "One hundred ten rupees and twenty-five paise");
  assert.equal(amountInWords(12_030_000), "One lakh twenty thousand three hundred rupees");
  assert.equal(amountInWords(250_000_000_00), "Twenty-five crore rupees");
  assert.equal(amountInWords(50), "Fifty paise");
});

test("a bill carries the shop, items, GST split, total and a pay QR when unpaid", () => {
  const doc = shopBill(order, shop, { paper: "80", payQr: true });
  const text = (l: PrintLine) => (l.t === "text" ? l.text : l.t === "row" ? `${l.left}|${l.right}` : "");
  const all = doc.lines.map(text);
  assert.ok(all.includes("శ్రీ సాయి టిఫిన్స్"));
  assert.ok(all.includes("Tax invoice"));
  assert.ok(all.includes("CGST 2.5%|₹2.63") || all.includes("CGST 2.5%|₹2.62"));
  assert.ok(all.includes("Total|₹110.25"));
  assert.ok(all.includes("Discount|-₹10"));
  const qr = doc.lines.find((l) => l.t === "qr");
  assert.ok(qr && qr.t === "qr" && qr.value === upiPayLink(shop, 11025, "Bill 118 at Sri Sai Tiffins", "abcd1234efgh"));
  const paid = shopBill({ ...order, pay: "COMPLETED", method: "UPI" }, shop, { paper: "58", payQr: true });
  assert.equal(paid.lines.some((l) => l.t === "qr"), false, "no QR once paid");
});

test("a bill prints its stored number, and no guessed number before the server has saved it", () => {
  const text = (l: PrintLine) => (l.t === "text" ? l.text : l.t === "row" ? `${l.left}|${l.right}` : "");
  const saved = shopBill({ ...order, billNo: "26-27/42" }, shop, { paper: "80" }).lines.map(text);
  assert.ok(saved.some((l) => l.endsWith("|Invoice no. 26-27/42")));
  const waiting = shopBill({ ...order, billNo: "26-27/42" }, shop, { paper: "80", unconfirmed: true }).lines.map(text);
  assert.equal(waiting.some((l) => l.includes("26-27/42")), false);
  assert.ok(waiting.some((l) => l.endsWith("|Invoice no. once online")));
  assert.ok(waiting.includes("Reprint from Orders for the numbered bill"));
});

test("a kitchen ticket has the token and items, no prices", () => {
  const doc = kitchenTicket(order, shop);
  const items = doc.lines.find((l) => l.t === "items");
  assert.ok(items && items.t === "items" && !items.prices);
  assert.ok(doc.lines.some((l) => l.t === "text" && l.text === "#118"));
  assert.equal(JSON.stringify(doc).includes("₹"), false);
});

test("thermal printers get raster bands, a feed and a cut, once per copy", () => {
  const bits = new Uint8Array(48 * 300).fill(0xff);
  const out = escposRaster(bits, 48, 300, 2);
  const starts = [...out.keys()].filter((i) => out[i] === 0x1d && out[i + 1] === 0x76 && out[i + 2] === 0x30);
  assert.equal(starts.length, 6, "3 bands of up to 128 rows, twice");
  assert.deepEqual([...out.subarray(0, 2)], [0x1b, 0x40]);
  const cuts = [...out.keys()].filter((i) => out[i] === 0x1d && out[i + 1] === 0x56 && out[i + 2] === 0x42);
  assert.equal(cuts.length, 2);
});
