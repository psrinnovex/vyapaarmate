import { cleanPhone } from "@shared/sync/model";
import { requestCode } from "@/sync";

/**
 * Why a code was sent: sign in (C18), make an account (C19), add a phone after an email sign-in
 * (C18 ?add=phone), or confirm deleting the account (C28). All are "customer" codes on the server.
 */
export type CodeFor = "signin" | "signup" | "add" | "delete";

/** The code C18, C19 or C28 asked for, carried to the code screen in memory (never in the URL). */
export interface PendingCode {
  phone: string;
  otpId: string;
  for: CodeFor;
  name?: string;
  email?: string;
  /** Only from development servers: shown as "Testing: your code is ...". */
  devCode?: string;
  /** When another code may be asked for (epoch ms). */
  resendAt: number;
}

let pending: PendingCode | null = null;

export const pendingCode = () => pending;

export async function sendCustomerCode(phone: string, why: CodeFor, extra: { name?: string; email?: string } = {}): Promise<PendingCode> {
  const clean = cleanPhone(phone);
  const sent = await requestCode(clean, "customer");
  pending = { phone: clean, otpId: sent.otpId, for: why, ...extra, devCode: sent.devCode, resendAt: Date.now() + (sent.resendIn ?? 30) * 1000 };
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
