import type { Cycle } from "@/features/billing/plans";
import { COMPANY } from "@/features/company";
import { HttpError } from "@/server/http";
import { gatewayOn } from "./settings";

/**
 * One interface for every payment gateway VyapaarMate talks to (docs/billing.md):
 * - our plan payments (one-time checkout, or a UPI AutoPay mandate that we charge each period);
 * - a shop's own Cashfree account (its own keys), used to take its customers' order payments;
 * - refunds through that same account.
 * The built-in test gateway ("sandbox") and Cashfree implement it. Results arrive by webhook and are
 * double-checked with status(), so a missed webhook never loses a payment.
 */

export type PayStatus = "pending" | "paid" | "failed" | "expired";
export type MandateStatus = "pending" | "active" | "paused" | "cancelled" | "failed";

/** A shop's own gateway keys, pasted by its owner. Calls with them act on the shop's account. */
export interface ShopKeys {
  appId: string;
  secret: string;
  mode: "sandbox" | "production";
}

export interface Party {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
}

/** How the payer's browser opens the gateway's page. */
export type Launch = { kind: "redirect"; url: string } | { kind: "cashfree"; sessionId: string; mode: "sandbox" | "production"; flow: "payment" | "mandate" };

export interface CheckoutInput {
  /** Our id (billing order "bo_…" or order payment "op_…"); also the gateway's order id. */
  id: string;
  amountPaise: number;
  note: string;
  payer: Party;
  returnUrl: string;
  expiresAt: Date;
  /** The shop's own keys, for order payments (absent for our plan payments). */
  merchant?: ShopKeys | null;
  /** The shop, so its gateway's webhook comes back to that shop's address. */
  shopId?: string;
}

export interface MandateInput {
  id: string;
  /** Charged now (the first period). */
  firstPaise: number;
  /** Charged each period after. */
  recurringPaise: number;
  /** The most one debit may take (plan changes and extras). */
  maxPaise: number;
  cycle: Cycle;
  note: string;
  payer: Party;
  returnUrl: string;
  expiresAt: Date;
}

export interface ProviderEvent {
  kind: "payment" | "mandate" | "charge" | "refund";
  /** Our id: billing order, order payment or refund. */
  id: string;
  status: string;
  ref?: string;
  amountPaise?: number;
  /** Unique per gateway event, so a repeated webhook is handled once. */
  eventId: string;
}

export interface PaymentProvider {
  name: "sandbox" | "cashfree";
  checkout(input: CheckoutInput): Promise<{ ref: string; launch: Launch }>;
  status(id: string, merchant?: ShopKeys | null): Promise<{ status: PayStatus; paymentRef?: string; amountPaise?: number }>;
  mandate(input: MandateInput): Promise<{ ref: string; launch: Launch }>;
  mandateStatus(ref: string): Promise<MandateStatus>;
  /**
   * Debits a mandate on the day of `scheduleAt` (India's date). The gateway tells the payer first, at
   * least 24 hours ahead, as RBI asks. The result arrives later (webhook or chargeStatus).
   */
  charge(input: { mandateRef: string; id: string; amountPaise: number; note: string; scheduleAt: Date }): Promise<{ ref: string }>;
  chargeStatus(id: string, mandateRef: string): Promise<PayStatus>;
  /** Calls off a charge that was raised and not yet taken. Throws when the gateway refuses. */
  cancelCharge(id: string, mandateRef: string): Promise<void>;
  cancelMandate(ref: string): Promise<void>;
  refund(input: { paymentId: string; refundId: string; amountPaise: number; reason: string; merchant?: ShopKeys | null }): Promise<{ ref: string }>;
  refundStatus(input: { paymentId: string; refundId: string; merchant?: ShopKeys | null }): Promise<"pending" | "done" | "failed">;
  /** Which of the gateway's environments a shop's keys belong to, or null when the gateway refuses them. */
  checkKeys(keys: { appId: string; secret: string }): Promise<"sandbox" | "production" | null>;
  /** Checks a webhook's signature (with a shop's secret for its own payments); throws when it is not from this gateway. */
  verify(raw: string, headers: Headers, secret?: string): void;
  /** What a verified webhook means, in our terms. */
  events(payload: Record<string, unknown>): ProviderEvent[];
}

/** The site's public address, for return links and webhooks. */
export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.VM_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** Which gateway takes payments: "sandbox" until Cashfree keys are added (Settings, or VM_PAYMENT_PROVIDER). */
export function providerName(): "sandbox" | "cashfree" {
  return gatewayOn() ? "cashfree" : "sandbox";
}

/**
 * Which gateway a shop's own keys are for. A live site always uses Cashfree (the shop's keys need
 * no setting of ours); a test site uses the test gateway unless VM_PAYMENT_PROVIDER=cashfree.
 */
export function shopProviderName(): "sandbox" | "cashfree" {
  if (process.env.VM_PAYMENT_PROVIDER === "cashfree") return "cashfree";
  if (process.env.NODE_ENV === "production" && process.env.VM_ALLOW_TEST_PAYMENTS !== "true") return "cashfree";
  return "sandbox";
}

/**
 * Live sites must not take test payments by accident: the test gateway only runs in production
 * when VM_ALLOW_TEST_PAYMENTS=true (for a pilot or a staging site).
 */
export function assertPaymentsOpen() {
  if (providerName() === "sandbox" && process.env.NODE_ENV === "production" && process.env.VM_ALLOW_TEST_PAYMENTS !== "true") {
    throw new HttpError(503, "Online payments aren't switched on yet. Your plan stays as it is; try again later.");
  }
  assertInvoicesReady();
}

/** Whether money can be paid to VyapaarMate online here (assertPaymentsOpen would let it through). */
export function paymentsOpen() {
  try {
    assertPaymentsOpen();
    return true;
  } catch {
    return false;
  }
}

/**
 * Money paid to VyapaarMate (plans, fee top-ups) is billed with 18% GST on a tax invoice, which must
 * carry VyapaarMate's GSTIN: until it is set (Settings, Company details), production takes no such payment.
 */
/** Whether our invoices can carry our GSTIN: always outside production, and in production once it is set. */
export function invoicesReady() {
  return process.env.NODE_ENV !== "production" || !!COMPANY.gstin;
}

export function assertInvoicesReady() {
  if (!invoicesReady()) {
    throw new HttpError(503, "Paying VyapaarMate opens once our GST registration is on the invoices. Your plan stays as it is; try again later.");
  }
}

let cached: PaymentProvider | null = null;
export async function provider(name = providerName()): Promise<PaymentProvider> {
  if (cached?.name === name) return cached;
  cached = name === "cashfree" ? (await import("./cashfree")).cashfree : (await import("./sandbox")).sandbox;
  return cached;
}
