import { test } from "node:test";
import assert from "node:assert/strict";
import type { Order } from "@/features/sync/model";
import { matchAlert, parseAlert } from "./alerts";

const NOW = Date.parse("2026-12-12T06:00:00Z");
const order = (id: string, total: number, extra: Partial<Order> = {}): Order =>
  ({ id, shopId: "s", token: Number(id.slice(1)), total, pay: "PENDING", status: "ACCEPTED", method: "UPI", createdAt: NOW - 10 * 60_000, claim: null, ...extra }) as Order;

test("payment alerts from UPI and bank apps are read; money going out is not", () => {
  assert.deepEqual(parseAlert("₹110.25 received from RAVI KUMAR"), { amount: 11025, ref: null, from: "RAVI KUMAR", text: "₹110.25 received from RAVI KUMAR" });
  assert.equal(parseAlert("Received Rs. 1,240 from ravi@okaxis UPI Ref No 412345678901")?.amount, 124000);
  assert.equal(parseAlert("Received Rs. 1,240 from ravi@okaxis UPI Ref No 412345678901")?.ref, "412345678901");
  assert.equal(parseAlert("Rs.110.25 credited to A/c XX1234 on 12-12-26 by UPI Ref No 412345678901. -SBI")?.amount, 11025);
  assert.equal(parseAlert("Ravi paid you ₹60")?.amount, 6000);
  assert.equal(parseAlert("₹110 debited from A/c XX1234 to merchant@upi"), null);
  assert.equal(parseAlert("You paid ₹110 to Sri Sai Tiffins"), null);
  assert.equal(parseAlert("Payment request of ₹110 from Ravi"), null);
  assert.equal(parseAlert("Your OTP is 123456"), null);
});

test("an alert finds its order by reference, then by a customer saying paid, never guessing between two", () => {
  const a = order("o1", 11025);
  const b = order("o2", 11025, { claim: { at: NOW, ref: "412345678901", amount: 11025, open: true, tries: 0 } });
  const c = order("o3", 6000);
  const old = order("o4", 9000, { createdAt: NOW - 5 * 60 * 60_000 });
  assert.equal(matchAlert({ amount: 11025, ref: "412345678901", from: null, text: "" }, [a, b, c], NOW).kind, "one");
  assert.equal((matchAlert({ amount: 11025, ref: null, from: null, text: "" }, [a, b, c], NOW) as { order: Order }).order.id, "o2", "the one that says paid");
  assert.equal(matchAlert({ amount: 11025, ref: null, from: null, text: "" }, [a, { ...b, claim: null }], NOW).kind, "many");
  assert.equal((matchAlert({ amount: 6000, ref: null, from: null, text: "" }, [a, b, c], NOW) as { order: Order }).order.id, "o3");
  assert.equal(matchAlert({ amount: 9000, ref: null, from: null, text: "" }, [old], NOW).kind, "none", "older than two hours");
  assert.equal(matchAlert({ amount: 6000, ref: null, from: null, text: "" }, [{ ...c, pay: "COMPLETED" }], NOW).kind, "none");
});
