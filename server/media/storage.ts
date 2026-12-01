import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import { pepper } from "@/server/auth/tokens";
import { presign, type S3Config } from "./sigv4";

/**
 * Where uploaded images live. Two areas: "public" (shop and item photos, served to anyone, cached
 * for a year) and "private" (originals and business documents, only through short signed links).
 *
 *   VM_STORAGE_DRIVER=local  files under VM_MEDIA_DIR (default .data/media), served by the app.
 *   VM_STORAGE_DRIVER=s3     an S3-compatible service (Supabase Storage, AWS S3, R2, MinIO):
 *                            VM_S3_ENDPOINT, VM_S3_REGION, VM_S3_ACCESS_KEY, VM_S3_SECRET_KEY,
 *                            VM_S3_PUBLIC_BUCKET, VM_S3_PRIVATE_BUCKET, NEXT_PUBLIC_MEDIA_BASE.
 */

export type Area = "public" | "private";

export interface Upload {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
}

export interface Storage {
  readonly kind: "local" | "s3";
  /** Where a device uploads the original (straight to storage, not through the app). */
  uploadUrl(key: string, contentType: string, bytes: number): Upload;
  read(area: Area, key: string): Promise<Buffer>;
  size(area: Area, key: string): Promise<number | null>;
  write(area: Area, key: string, body: Buffer, contentType: string): Promise<void>;
  remove(area: Area, key: string): Promise<void>;
  /** A short-lived link to a private file. */
  signedUrl(key: string, seconds: number): string;
}

const IMMUTABLE = "public, max-age=31536000, immutable";

// ---------- Local (development and self-hosting) ----------

export function signLocal(value: string, expires: number) {
  return createHmac("sha256", `media:${pepper()}`).update(`${value}:${expires}`).digest("base64url");
}

export function checkLocal(value: string, expires: number, sig: string) {
  if (!sig || expires < Date.now() / 1000) return false;
  const expected = Buffer.from(signLocal(value, expires));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

class LocalStorage implements Storage {
  readonly kind = "local" as const;
  private root = process.env.VM_MEDIA_DIR || join(process.cwd(), ".data", "media");

  path(area: Area, key: string) {
    const clean = normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
    if (clean.includes("..")) throw new Error("Bad media key.");
    return join(this.root, area, clean);
  }

  uploadUrl(key: string, contentType: string, bytes: number): Upload {
    const expires = Math.floor(Date.now() / 1000) + 600;
    const sig = signLocal(`put:${key}:${contentType}:${bytes}`, expires);
    return { url: `/api/v2/media/upload?key=${encodeURIComponent(key)}&type=${encodeURIComponent(contentType)}&bytes=${bytes}&exp=${expires}&sig=${sig}`, method: "PUT", headers: { "Content-Type": contentType } };
  }

  async read(area: Area, key: string) {
    return readFile(this.path(area, key));
  }

  async size(area: Area, key: string) {
    try {
      return (await stat(this.path(area, key))).size;
    } catch {
      return null;
    }
  }

  async write(area: Area, key: string, body: Buffer) {
    const file = this.path(area, key);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, body);
  }

  async remove(area: Area, key: string) {
    await rm(this.path(area, key), { force: true });
  }

  signedUrl(key: string, seconds: number) {
    const expires = Math.floor(Date.now() / 1000) + seconds;
    return `/api/v2/media/file/private/${key.split("/").map(encodeURIComponent).join("/")}?exp=${expires}&sig=${signLocal(`get:${key}`, expires)}`;
  }
}

// ---------- S3-compatible ----------

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

class S3Storage implements Storage {
  readonly kind = "s3" as const;
  private config: S3Config = {
    endpoint: need("VM_S3_ENDPOINT"),
    region: process.env.VM_S3_REGION || "ap-south-1",
    accessKey: need("VM_S3_ACCESS_KEY"),
    secretKey: need("VM_S3_SECRET_KEY"),
    virtualHost: process.env.VM_S3_VIRTUAL_HOST === "true"
  };
  private buckets: Record<Area, string> = { public: need("VM_S3_PUBLIC_BUCKET"), private: need("VM_S3_PRIVATE_BUCKET") };

  uploadUrl(key: string, contentType: string, bytes: number): Upload {
    const headers = { "Content-Type": contentType, "Content-Length": String(bytes) };
    const url = presign(this.config, { method: "PUT", bucket: this.buckets.private, key, expires: 600, headers });
    // Browsers set Content-Length themselves; the signature still holds them to it.
    return { url, method: "PUT", headers: { "Content-Type": contentType } };
  }

  async read(area: Area, key: string) {
    const response = await fetch(presign(this.config, { method: "GET", bucket: this.buckets[area], key, expires: 300 }), { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Storage read ${key}: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }

  async size(area: Area, key: string) {
    const response = await fetch(presign(this.config, { method: "HEAD", bucket: this.buckets[area], key, expires: 300 }), { method: "HEAD", signal: AbortSignal.timeout(15_000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Storage head ${key}: ${response.status}`);
    return Number(response.headers.get("content-length") ?? 0);
  }

  async write(area: Area, key: string, body: Buffer, contentType: string) {
    const url = presign(this.config, { method: "PUT", bucket: this.buckets[area], key, expires: 300 });
    const response = await fetch(url, {
      method: "PUT",
      body: new Uint8Array(body),
      headers: { "Content-Type": contentType, "Cache-Control": area === "public" ? IMMUTABLE : "private, no-store" },
      signal: AbortSignal.timeout(30_000)
    });
    if (!response.ok) throw new Error(`Storage write ${key}: ${response.status} ${(await response.text()).slice(0, 200)}`);
  }

  async remove(area: Area, key: string) {
    await fetch(presign(this.config, { method: "DELETE", bucket: this.buckets[area], key, expires: 300 }), { method: "DELETE", signal: AbortSignal.timeout(15_000) });
  }

  signedUrl(key: string, seconds: number) {
    return presign(this.config, { method: "GET", bucket: this.buckets.private, key, expires: seconds });
  }
}

declare global {
  var __vmStorage: Storage | undefined;
}

export function storage(): Storage {
  return (globalThis.__vmStorage ??= (process.env.VM_STORAGE_DRIVER ?? "local") === "s3" ? new S3Storage() : new LocalStorage());
}

/** The local driver, when it is the one in use (each route bundle has its own copy of the class, so no instanceof). */
export function localStorageDriver() {
  const s = storage();
  return s.kind === "local" ? (s as LocalStorage) : null;
}

export { IMMUTABLE };
