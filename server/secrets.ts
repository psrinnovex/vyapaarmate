import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { HttpError } from "@/server/http";

/**
 * Seals a secret we must keep but never show again: a shop's own Cashfree keys, an admin's
 * authenticator secret, a phone's push token. AES-256-GCM with a key made from VM_SECRETS_KEY
 * (kept only in Vercel as a Sensitive variable, never in the database). The context (for example
 * the shop id) is bound in, so a sealed value copied to another row does not open. Stored as
 * "v1.iv.tag.data". To change the key, move the old one to VM_SECRETS_KEY_PREVIOUS: values sealed
 * with it still open, new ones use the new key, and the daily clean-up seals the old ones again
 * (server/reseal.ts) so the old key can then be removed.
 */

const DEV_KEY = "vyapaarmate-local-development-only-secrets";

const derive = (raw: string) => createHash("sha256").update(raw).digest();

function keys() {
  const raw = process.env.VM_SECRETS_KEY?.trim();
  const previous = process.env.VM_SECRETS_KEY_PREVIOUS?.trim();
  if (raw && raw.length >= 32) return [derive(raw), ...(previous && previous.length >= 32 ? [derive(previous)] : [])];
  if (process.env.NODE_ENV === "production") throw new HttpError(503, "Private keys can't be saved yet. Try again later");
  return [derive(DEV_KEY)];
}

const b64 = (b: Buffer) => b.toString("base64url");

/** True for a value made by seal(), so older plain values can be told apart and sealed. */
export const isSealed = (value: string) => /^v1\.[\w-]+\.[\w-]+\.[\w-]*$/.test(value);

export function seal(value: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys()[0], iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", b64(iv), b64(cipher.getAuthTag()), b64(data)].join(".");
}

/** Opens a sealed value; stale is true when it was sealed with VM_SECRETS_KEY_PREVIOUS and should be sealed again. */
export function open(sealed: string, context: string) {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || data === undefined) throw new Error("Not a sealed value.");
  let failure: unknown;
  for (const [index, key] of keys().entries()) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
      decipher.setAAD(Buffer.from(context, "utf8"));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      const value = Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
      return { value, stale: index > 0 };
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

export const unseal = (sealed: string, context: string) => open(sealed, context).value;

/** The value sealed again with the current key, or null when it already uses it. */
export function reseal(sealed: string, context: string) {
  const { value, stale } = open(sealed, context);
  return stale ? seal(value, context) : null;
}
