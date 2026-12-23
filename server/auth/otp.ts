import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { codeEmail } from "@/server/notify/email";
import { aboutOurAccount, WhatsAppRefused } from "@/server/notify/graph";
import { sendCode, sendEmail, showCodesInDevelopment } from "@/server/notify/senders";
import { CODE_MINUTES } from "./code-minutes";
import { newId, pepper, sha256, sixDigits } from "./tokens";

/**
 * Six-digit codes sent to a phone. A code lasts 10 minutes and allows 5 tries. Sending is limited
 * per phone (one every 30 seconds, 5 an hour) and per network address (30 an hour).
 */

const RESEND_SECONDS = 30;

const hashCode = (id: string, code: string) => sha256(`${id}:${code}:${pepper()}`);

/** The same limits and storage for an email code; `to` is the address. */
export async function startEmailCode(email: string, purpose: string, ip: string) {
  return startCode(
    email,
    purpose,
    ip,
    async (code) => {
      await sendEmail(email, codeEmail(code, CODE_MINUTES));
    },
    "email"
  );
}

export async function startCode(phone: string, purpose: string, ip: string, deliver: (code: string) => Promise<void> = (code) => sendCode(phone, code), channel: "phone" | "email" = "phone") {
  const [recent] = await query<{ last: Date | null; hour: number }>(
    "SELECT max(created_at) AS last, count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS hour FROM vm.otp WHERE phone = $1",
    [phone]
  );
  if (recent?.last && Date.now() - new Date(recent.last).getTime() < RESEND_SECONDS * 1000) {
    const wait = Math.ceil((new Date(recent.last).getTime() + RESEND_SECONDS * 1000 - Date.now()) / 1000);
    throw new HttpError(429, `Wait ${wait} seconds before asking for another code.`, { resendIn: wait });
  }
  if ((recent?.hour ?? 0) >= 5) throw new HttpError(429, "Too many codes for this number. Try again in an hour.");
  const [byIp] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.otp WHERE ip = $1 AND created_at > now() - interval '1 hour'", [ip]);
  if ((byIp?.n ?? 0) >= 30) throw new HttpError(429, "Too many codes from this network. Try again later.");

  const id = newId("otp");
  const code = sixDigits();
  await query("INSERT INTO vm.otp (id, phone, purpose, code_hash, expires_at, ip) VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5), $6)", [
    id,
    phone,
    purpose,
    hashCode(id, code),
    CODE_MINUTES,
    ip
  ]);
  await deliver(code).catch((error: unknown) => {
    // This number can't get WhatsApp messages; asking again won't help.
    if (error instanceof WhatsAppRefused && !aboutOurAccount(error)) throw new HttpError(400, "WhatsApp can't deliver a code to this number. Check it, or use your email.");
    throw error;
  });
  return { otpId: id, resendIn: RESEND_SECONDS, devCode: showCodesInDevelopment(channel) ? code : undefined };
}

/** Checks a code; on success it is used up and cannot be used again. */
export async function verifyCode(otpId: string, phone: string, code: string, purpose: string) {
  const [row] = await query<{ id: string; phone: string; purpose: string; code_hash: string; attempts: number; used_at: Date | null; expires_at: Date }>(
    "UPDATE vm.otp SET attempts = attempts + 1 WHERE id = $1 RETURNING id, phone, purpose, code_hash, attempts, used_at, expires_at",
    [otpId]
  );
  if (!row || row.phone !== phone || row.purpose !== purpose) throw new HttpError(400, "That code has expired. Ask for a new one.");
  if (row.used_at) throw new HttpError(400, "That code was already used. Ask for a new one.");
  if (new Date(row.expires_at).getTime() < Date.now()) throw new HttpError(400, "That code has expired. Ask for a new one.");
  if (row.attempts > 5) throw new HttpError(429, "Too many wrong codes. Ask for a new one.");
  if (hashCode(row.id, code.replace(/\D/g, "")) !== row.code_hash) {
    const left = 5 - row.attempts;
    throw new HttpError(400, left > 0 ? `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code is not right. Ask for a new one.");
  }
  const [used] = await query("UPDATE vm.otp SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id", [otpId]);
  if (!used) throw new HttpError(400, "That code was already used. Ask for a new one.");
}
