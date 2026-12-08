import type { Cycle } from "@/features/billing/plans";
import { HttpError } from "@/server/http";

/**
 * One interface for every payment gateway VyapaarMate talks to (docs/billing.md):
 * - our plan payments (one-time checkout, or a UPI AutoPay mandate that we charge each period);
 * - a Pro shop's own gateway account, used to take its customers' order payments;
 * - refunds and merchant onboarding for that account.
 * The built-in test gateway ("sandbox") and Cashfree implement it. Results arrive by webhook and are
 * double-checked with status(), so a missed webhook never loses a payment.
 */

export type PayStatus = "pending" | "paid" | "failed" | "expired";
export type MandateStatus = "pending" | "active" | "paused" | "cancelled" | "failed";
export type MerchantStatus = "onboarding" | "active" | "suspended";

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
  /** The shop's own gateway account, for order payments. */
  merchant?: string | null;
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
  kind: "payment" | "mandate" | "charge" | "refund" | "merchant";
  /** Our id: billing order, order payment, refund or shop. */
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
  status(id: string, merchant?: string | null): Promise<{ status: PayStatus; paymentRef?: string; amountPaise?: number }>;
  mandate(input: MandateInput): Promise<{ ref: string; launch: Launch }>;
  mandateStatus(ref: string): Promise<MandateStatus>;
  /** Debits a mandate. The result arrives later (webhook or chargeStatus). */
  charge(input: { mandateRef: string; id: string; amountPaise: number; note: string }): Promise<{ ref: string }>;
  chargeStatus(id: string, mandateRef: string): Promise<PayStatus>;
  cancelMandate(ref: string): Promise<void>;
  refund(input: { paymentId: string; refundId: string; amountPaise: number; reason: string; merchant?: string | null }): Promise<{ ref: string }>;
  refundStatus(input: { paymentId: string; refundId: string; merchant?: string | null }): Promise<"pending" | "done" | "failed">;
  onboard(input: { shopId: string; name: string; phone: string; email?: string | null; returnUrl: string }): Promise<{ ref: string; url: string }>;
  merchantStatus(ref: string): Promise<MerchantStatus>;
  /** Checks a webhook's signature; throws when it is not from this gateway. */
  verify(raw: string, headers: Headers): void;
  /** What a verified webhook means, in our terms. */
  events(payload: Record<string, unknown>): ProviderEvent[];
}

/** The site's public address, for return links and webhooks. */
export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.VM_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** Which gateway takes payments: VM_PAYMENT_PROVIDER, "sandbox" until Cashfree keys are added. */
export function providerName(): "sandbox" | "cashfree" {
  return process.env.VM_PAYMENT_PROVIDER === "cashfree" ? "cashfree" : "sandbox";
}

/**
 * Live sites must not take test payments by accident: the test gateway only runs in production
 * when VM_ALLOW_TEST_PAYMENTS=true (for a pilot or a staging site).
 */
export function assertPaymentsOpen() {
  if (providerName() === "sandbox" && process.env.NODE_ENV === "production" && process.env.VM_ALLOW_TEST_PAYMENTS !== "true") {
    throw new HttpError(503, "Online payments aren't switched on yet. Your plan stays as it is; try again later.");
  }
}

let cached: PaymentProvider | null = null;
export async function provider(name = providerName()): Promise<PaymentProvider> {
  if (cached?.name === name) return cached;
  cached = name === "cashfree" ? (await import("./cashfree")).cashfree : (await import("./sandbox")).sandbox;
  return cached;
}
