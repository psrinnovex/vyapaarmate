import { cleanPhone } from "@shared/sync/model";
import { requestCode } from "@/sync";

/**
 * The code that BA02 asked for, carried to BA02c in memory (never in the URL: in development the
 * server sends the code itself back as devCode).
 */
export interface PendingCode {
  /** Where the code went: a phone number, or an email address while phone codes are off. */
  phone: string;
  otpId: string;
  devCode?: string;
  /** When another code may be asked for (epoch ms). */
  resendAt: number;
}

let pending: PendingCode | null = null;

export const pendingCode = () => pending;

/** Sends the business sign-in code to a phone, or to the account's email (`to` has an @) while phone codes are off. */
export async function sendBusinessCode(to: string): Promise<PendingCode> {
  const clean = to.includes("@") ? to.trim().toLowerCase() : cleanPhone(to);
  const sent = await requestCode(clean, "business");
  pending = { phone: clean, otpId: sent.otpId, devCode: sent.devCode, resendAt: Date.now() + (sent.resendIn ?? 30) * 1000 };
  return pending;
}

export function clearPendingCode() {
  pending = null;
}

/** "98490 12345" while typing; digits only, at most 10. */
export function formatPhoneInput(value: string) {
  const digits = value.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "").slice(0, 10);
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}
