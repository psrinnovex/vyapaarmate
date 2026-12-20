import { randomBytes } from "node:crypto";
import { MIN_TOPUP } from "@/features/billing/fees";
import { CHECKOUT_MINUTES, rupees } from "@/features/billing/plans";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { appUrl, assertPaymentsOpen, provider, providerName, type Launch } from "@/server/payments/provider";
import type { Grant } from "@/server/sync/visibility";
import { writeFeeInvoice } from "./direct";
import { credit, publish } from "./fees";
import { billingDetails, notifyOwner, safeReturn } from "./service";

/**
 * Order fee balance top-ups paid online (docs/fees-and-trust.md): the owner picks an amount, pays on
 * the gateway's page (UPI, card or net banking, to VyapaarMate's own Cashfree account), and the balance,
 * the GST invoice (VMF) and paused online orders update the moment the payment goes through, by
 * webhook or by the next look. No one at VyapaarMate has to check a bank statement. Paying our UPI ID
 * directly and sending the reference (direct.ts) still works for owners who prefer it.
 */

const MAX_TOPUP = 5_000_000; // ₹50,000

export interface Topup {
  id: string;
  shop_id: string;
  account_id: string | null;
  amount_paise: number;
  provider: string;
  provider_ref: string | null;
  status: "created" | "paid" | "failed" | "expired" | "cancelled";
  payment_ref: string | null;
  failure: string | null;
  invoice_id: string | null;
  created_at: Date;
  expires_at: Date;
  paid_at: Date | null;
}

export async function topupOf(id: string): Promise<Topup | null> {
  const [row] = await query<Topup>("SELECT * FROM vm.fee_topup WHERE id = $1", [id]);
  return row ?? null;
}

/** Opens the gateway's page for a top-up. Only the owner pays; the amount is in paise, GST included. */
export async function startTopup(grant: Grant, input: { shopId: string; amountPaise: number; returnTo?: string }, now = Date.now()): Promise<{ id: string; amount: number; url: string; launch: Launch }> {
  if (!grant.accountId) throw new HttpError(401, "Sign in to continue.");
  if (grant.role !== "owner" || grant.shopId !== input.shopId) throw new HttpError(403, "Only the owner can top up this business's balance.");
  assertPaymentsOpen();
  const amount = Math.round(input.amountPaise);
  if (!(amount >= MIN_TOPUP)) throw new HttpError(400, `The smallest top-up is ${rupees(MIN_TOPUP)}.`);
  if (amount > MAX_TOPUP) throw new HttpError(400, `The largest top-up is ${rupees(MAX_TOPUP)}.`);
  const [shop] = await query<{ name: string }>("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = $1", [input.shopId]);
  if (!shop) throw new HttpError(404, "No such business.");
  const billing = await billingDetails(input.shopId, grant.accountId);
  const id = `ft_${randomBytes(8).toString("hex")}`;
  const expires = new Date(now + CHECKOUT_MINUTES * 60_000);
  await query("INSERT INTO vm.fee_topup (id, shop_id, account_id, amount_paise, provider, expires_at) VALUES ($1,$2,$3,$4,$5,$6)", [id, input.shopId, grant.accountId, amount, providerName(), expires]);
  let result;
  try {
    result = await (await provider()).checkout({
      id,
      amountPaise: amount,
      note: "VyapaarMate order fees balance",
      payer: { id: grant.accountId, name: billing.name || shop.name, phone: billing.phone, email: billing.email },
      returnUrl: `${appUrl()}/pay/${id}/done?to=${encodeURIComponent(safeReturn(input.returnTo, "/console/money#balance"))}`,
      expiresAt: expires
    });
  } catch (error) {
    await query("UPDATE vm.fee_topup SET status = 'failed', failure = $2 WHERE id = $1", [id, "The payment page didn't open"]);
    console.error(`[fees] top-up ${id}: ${(error as Error).message}`);
    throw new HttpError(502, "The payment page didn't open. Try again in a minute.");
  }
  await query("UPDATE vm.fee_topup SET provider_ref = $2 WHERE id = $1", [id, result.ref]);
  return { id, amount, url: `${appUrl()}/pay/${id}`, launch: result.launch };
}

/**
 * A top-up's payment arrived (webhook or a look at the gateway). Paid: marked paid, added to the
 * balance and invoiced in one transaction, so a repeated webhook adds nothing. Safe to call many times.
 */
export async function onTopupPayment(id: string, status: string, paymentRef?: string, amountPaise?: number) {
  const topup = await topupOf(id);
  if (!topup || topup.status === "paid") return;
  const buyer = status === "paid" ? await billingDetails(topup.shop_id, null) : null;
  const done = await tx(async (db) => {
    const { rows } = await db.query<Topup>("SELECT * FROM vm.fee_topup WHERE id = $1 FOR UPDATE", [id]);
    const t = rows[0];
    if (!t || t.status === "paid") return null;
    if (status !== "paid") {
      if (t.status !== "created") return null;
      const failure = status === "expired" ? "The payment link expired" : status === "dropped" ? "The payment was not completed" : "The bank declined the payment";
      await db.query("UPDATE vm.fee_topup SET status = $2, failure = $3 WHERE id = $1", [id, status === "expired" ? "expired" : "failed", failure]);
      return null;
    }
    if (amountPaise !== undefined && amountPaise !== t.amount_paise) {
      // Money that doesn't match is never added by guess: the team sees it and sorts it out.
      await db.query("UPDATE vm.fee_topup SET status = 'failed', failure = $2 WHERE id = $1", [id, `Paid ${amountPaise} of ${t.amount_paise}`]);
      console.error(`[fees] top-up ${id} paid ${amountPaise}, expected ${t.amount_paise}; not added`);
      return null;
    }
    const state = await credit(db, t.shop_id, t.amount_paise, "topup", "Paid online", paymentRef || id, null);
    const invoice = await writeFeeInvoice(db, t.shop_id, buyer!, t.amount_paise, paymentRef ?? "", Date.now(), t.provider === "sandbox");
    await db.query("UPDATE vm.fee_topup SET status = 'paid', paid_at = now(), payment_ref = $2, invoice_id = $3 WHERE id = $1", [id, paymentRef ?? null, invoice.id]);
    return { shopId: t.shop_id, amount: t.amount_paise, state };
  });
  if (!done) return;
  await publish(done.shopId);
  await notifyOwner(done.shopId, "Balance topped up", `${rupees(done.amount)} added. Your VyapaarMate balance is ${rupees(done.state.balance)}${done.state.paused ? "" : "; online orders are on"}. Your GST invoice is in Money.`, "/console/money#balance");
}

/** Where a top-up stands; asks the gateway when no webhook has arrived yet. */
export async function checkTopup(id: string): Promise<Topup> {
  let topup = await topupOf(id);
  if (!topup) throw new HttpError(404, "This payment doesn't exist.");
  if (topup.status === "created") {
    try {
      const seen = await (await provider(topup.provider as "sandbox" | "cashfree")).status(id);
      if (seen.status === "paid") await onTopupPayment(id, "paid", seen.paymentRef, seen.amountPaise);
      else if (seen.status === "failed" || seen.status === "expired") await onTopupPayment(id, seen.status);
    } catch (error) {
      console.error(`[fees] top-up status ${id}: ${(error as Error).message}`);
    }
    topup = (await topupOf(id))!;
    if (topup.status === "created" && Date.now() > new Date(topup.expires_at).getTime() + 10 * 60_000) {
      await onTopupPayment(id, "expired");
      topup = (await topupOf(id))!;
    }
  }
  return topup;
}

/** Top-ups nobody finished: looked up at the gateway, part of billing.tick. */
export async function checkOpenTopups() {
  const open = await query<{ id: string }>("SELECT id FROM vm.fee_topup WHERE status = 'created' AND created_at < now() - interval '10 minutes' LIMIT 200");
  for (const { id } of open) await checkTopup(id).catch(() => undefined);
  return open.length;
}
