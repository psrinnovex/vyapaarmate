import assert from "node:assert/strict";
import { test } from "node:test";
import { COMPANY } from "@/features/company";
import { ownerPayee, payee } from "./direct";

test("owners see no account to pay into until our GSTIN can go on the invoice", () => {
  const env = process.env as Record<string, string | undefined>;
  const before = { node: env.NODE_ENV, upi: env.VM_PAY_UPI_ID, gstin: COMPANY.gstin };
  try {
    env.VM_PAY_UPI_ID = "vyapaarmate@okaxis";
    env.NODE_ENV = "production";
    (COMPANY as { gstin: string | null }).gstin = null;
    assert.equal(payee().upi, "vyapaarmate@okaxis", "the team still sees it");
    assert.equal(ownerPayee().upi, null);
    assert.equal(ownerPayee().bank, null);
    (COMPANY as { gstin: string | null }).gstin = "37ABCDE1234F1Z5";
    assert.equal(ownerPayee().upi, "vyapaarmate@okaxis");
  } finally {
    env.NODE_ENV = before.node;
    env.VM_PAY_UPI_ID = before.upi;
    (COMPANY as { gstin: string | null }).gstin = before.gstin;
  }
});
