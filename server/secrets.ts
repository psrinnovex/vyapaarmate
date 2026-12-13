import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { HttpError } from "@/server/http";

/**
 * Seals a secret we must keep but never show again, such as a shop's own Cashfree secret key:
 * AES-256-GCM with a key made from VM_SECRETS_KEY. The context (for example the shop id) is bound
 * in, so a sealed value copied to another shop does not open. Stored as "v1.iv.tag.data".
 */

const DEV_KEY = "vyapaarmate-local-development-only-secrets";

function key() {
  const raw = process.env.VM_SECRETS_KEY?.trim();
  if (raw && raw.length >= 32) return createHash("sha256").update(raw).digest();
  if (process.env.NODE_ENV === "production") throw new HttpError(503, "Saving payment keys isn't switched on yet. Try again later");
  return createHash("sha256").update(DEV_KEY).digest();
}

const b64 = (b: Buffer) => b.toString("base64url");

export function seal(value: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", b64(iv), b64(cipher.getAuthTag()), b64(data)].join(".");
}

export function unseal(sealed: string, context: string) {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || data === undefined) throw new Error("Not a sealed value.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
