import { createHash, randomBytes, randomInt } from "node:crypto";
import { HttpError } from "@/server/http";

export const newToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const newId = (prefix: string) => `${prefix}_${randomBytes(10).toString("hex")}`;
export const sixDigits = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** Recovery codes: 8 characters from an alphabet without look-alikes, shown as XXXX-XXXX. */
export function recoveryCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[randomInt(0, alphabet.length)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

/**
 * Pepper for one-time codes, so a leaked table of hashes can't be checked against all 10^6 codes
 * offline; it also signs media and invoice links. A live site without it refuses rather than use
 * the public development value, which anyone could sign with.
 */
export function pepper() {
  const secret = process.env.VM_AUTH_SECRET || process.env.AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new HttpError(503, "Codes can't be checked yet. Try again later");
  return "vyapaarmate-local-development-only";
}
