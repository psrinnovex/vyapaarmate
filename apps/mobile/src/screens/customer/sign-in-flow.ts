import { cleanPhone } from "@shared/sync/model";
import { requestCode } from "@/sync";

/**
 * Why a code was sent: sign in (C18), make an account (C19), add a phone after an email sign-in
 * (C18 ?add=phone), or confirm deleting the account (C28). All are "customer" codes on the server.
 */
export type CodeFor = "signin" | "signup" | "add" | "delete";

/** The code C18, C19 or C28 asked for, carried to the code screen in memory (never in the URL). */
export interface PendingCode {
  /** Where the code went: a phone number, or empty when it went to `email` (phone codes off). */
  phone: string;
  otpId: string;
  for: CodeFor;
  name?: string;
  email?: string;
  /** The code went to `email`, not to the phone. */
  byEmail?: boolean;
  /** Only from development servers: shown as "Testing: your code is ...". */
  devCode?: string;
  /** When another code may be asked for (epoch ms). */
  resendAt: number;
}

let pending: PendingCode | null = null;

/** Set when the cart sends a guest to sign in: checkout opens by itself once they are back (30 minutes at most). */
let checkoutAfter = 0;
export const markCheckoutAfterSignIn = () => {
  checkoutAfter = Date.now();
};
export const checkoutAfterSignIn = () => Date.now() - checkoutAfter < 30 * 60_000;
export const takeCheckoutAfterSignIn = () => {
  const waiting = checkoutAfterSignIn();
  checkoutAfter = 0;
  return waiting;
};

export const pendingCode = () => pending;

/** Where a pending code went: the phone, or the email address. */
export const codeTarget = (code: PendingCode) => (code.byEmail ? (code.email ?? "") : code.phone);

/** Sends a code to a phone number, or to an email address (`to` has an @) while phone codes are off. */
export async function sendCustomerCode(to: string, why: CodeFor, extra: { name?: string; email?: string } = {}): Promise<PendingCode> {
  const byEmail = to.includes("@");
  const clean = byEmail ? to.trim().toLowerCase() : cleanPhone(to);
  const sent = await requestCode(clean, "customer");
  const where = byEmail ? { phone: "", email: clean, byEmail: true } : { phone: clean };
  pending = { otpId: sent.otpId, for: why, ...extra, ...where, devCode: sent.devCode, resendAt: Date.now() + (sent.resendIn ?? 30) * 1000 };
  return pending;
}

export function clearPendingCode() {
  pending = null;
}

/** Screens of the sign-in flow (route names in the customer stack). */
const FLOW = /^(sign-in|sign-up|reset-password)(\/|$)/;

/**
 * How many screens to close to leave the sign-in flow and land where it was opened from, given
 * the customer stack's route names (bottom first). 0 when the flow is the whole stack.
 */
export function flowDepth(names: string[]) {
  const first = names.findIndex((name) => FLOW.test(name));
  return first <= 0 ? 0 : names.length - first;
}

/**
 * How many screens to close after signing in to go back to the task that asked for it (the cart,
 * checkout, a shop). 0 when the flow was opened from a tab or a link: the customer lands on Home.
 * Adding a phone from the Account tab (`addingPhone`) is no sign-in, so it goes back there.
 */
export function backToTask(names: string[], addingPhone = false) {
  const depth = flowDepth(names);
  const under = names[names.length - 1 - depth];
  return depth > 0 && (addingPhone || under !== "(tabs)") ? depth : 0;
}
