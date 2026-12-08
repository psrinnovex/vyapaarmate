import { createHmac, timingSafeEqual } from "node:crypto";
import { pepper } from "@/server/auth/tokens";
import { appUrl } from "@/server/payments/provider";

/** Printable invoice pages open from the apps and emails without a session, through a signed link. */
const sign = (id: string, exp: number) => createHmac("sha256", pepper()).update(`invoice:${id}:${exp}`).digest("hex").slice(0, 32);

export function invoiceLink(id: string, hours = 24) {
  const exp = Math.floor(Date.now() / 1000) + hours * 3600;
  return `${appUrl()}/invoice/${id}?e=${exp}&t=${sign(id, exp)}`;
}

export function checkInvoiceLink(id: string, e: string | null, t: string | null) {
  const exp = Number(e);
  if (!t || !exp || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(id, exp));
  const given = Buffer.from(t);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
