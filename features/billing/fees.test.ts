import { test } from "node:test";
import assert from "node:assert/strict";
import { FEE_PER_ORDER, customerFee, ordersLeft, owes, shouldPause } from "./fees";
import { judge } from "./trust";

test("fees: ₹5 + ₹10 per completed online order, nothing for counter bills", () => {
  assert.equal(FEE_PER_ORDER, 1500);
  assert.equal(customerFee("app", 4000), 500);
  assert.equal(customerFee("counter", 4000), 0);
});

test("online orders pause before the balance could go below zero", () => {
  assert.equal(shouldPause({ balance: 15_000, open: 0 }), false);
  assert.equal(ordersLeft({ balance: 15_000, open: 0 }), 10);
  assert.equal(shouldPause({ balance: 3000, open: 1 }), false, "₹30 with one order in progress covers it and one more");
  assert.equal(shouldPause({ balance: 2900, open: 1 }), true, "₹29 can't cover another after the one in progress");
  assert.equal(shouldPause({ balance: 4500, open: 1 }), false);
  assert.equal(shouldPause({ balance: -100, open: 0 }), true);
});

test("an order owes its fees once it is handed over or paid, never when cancelled, not collected or refunded", () => {
  assert.equal(owes({ source: "app", status: "DELIVERED", pay: "PENDING" }), true);
  assert.equal(owes({ source: "app", status: "ACCEPTED", pay: "COMPLETED" }), true);
  assert.equal(owes({ source: "app", status: "CANCELLED", pay: "REFUNDED" }), false);
  assert.equal(owes({ source: "app", status: "CANCELLED", pay: "PENDING" }), false);
  assert.equal(owes({ source: "app", status: "CANCELLED", pay: "PENDING", disputed: true }), true, "the customer says they collected it");
  assert.equal(owes({ source: "counter", status: "DELIVERED", pay: "COMPLETED" }), false);
  assert.equal(owes({ status: "DELIVERED", pay: "COMPLETED" }), false, "orders from before fees");
});

test("one missed order is forgiven; two mean paying ahead until three are collected", () => {
  const t = (d: number) => Date.parse("2026-12-01T00:00:00Z") + d * 86_400_000;
  assert.equal(judge([]).payAtCounter, true);
  assert.equal(judge([{ kind: "no_show", at: t(1) }]).payAtCounter, true);
  assert.equal(judge([{ kind: "no_show", at: t(1) }, { kind: "late_cancel", at: t(2) }]).payAtCounter, true, "one late cancel is half a strike");
  const two = [{ kind: "no_show", at: t(1) }, { kind: "no_show", at: t(3) }];
  assert.equal(judge(two).payAtCounter, false);
  assert.equal(judge([...two, { kind: "done", at: t(4) }, { kind: "done", at: t(5) }]).payAtCounter, false);
  assert.equal(judge([...two, { kind: "done", at: t(4) }, { kind: "done", at: t(5) }, { kind: "done", at: t(6) }]).payAtCounter, true);
  assert.equal(judge([{ kind: "late_cancel", at: t(1) }, { kind: "late_cancel", at: t(2) }, { kind: "late_cancel", at: t(3) }, { kind: "late_cancel", at: t(4) }]).strikes, 2);
  // Pay-at-counter orders cancelled again and again: three cancels make a strike.
  const cancels = (k: number) => Array.from({ length: k }, (_, i) => ({ kind: "cancel", at: t(i + 1) }));
  assert.equal(judge(cancels(2)).strikes, 0);
  assert.equal(judge(cancels(3)).strikes, 1);
  assert.equal(judge(cancels(6)).payAtCounter, false);
  assert.equal(judge([...cancels(3), { kind: "no_show", at: t(7) }]).payAtCounter, false);
});
