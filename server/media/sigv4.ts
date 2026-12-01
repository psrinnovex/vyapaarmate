import { createHash, createHmac } from "node:crypto";

/**
 * AWS Signature Version 4 presigned URLs (query-string auth) for S3-compatible storage:
 * AWS S3, Supabase Storage's S3 endpoint, Cloudflare R2, MinIO. Path-style by default.
 * https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html
 */

export interface S3Config {
  endpoint: string;
  region: string;
  accessKey: string;
  secretKey: string;
  /** Virtual-hosted style (bucket.host) instead of path style (host/bucket). */
  virtualHost?: boolean;
}

const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data, "utf8").digest();
const hex = (data: string) => createHash("sha256").update(data, "utf8").digest("hex");

/** RFC 3986 encoding as S3 expects; "/" kept in object keys. */
export function encode(value: string, keepSlash = false) {
  return encodeURIComponent(value)
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(keepSlash ? /%2F/g : /$^/g, "/");
}

export function presign(
  config: S3Config,
  input: { method: "GET" | "PUT" | "HEAD" | "DELETE"; bucket: string; key: string; expires: number; headers?: Record<string, string>; now?: Date }
) {
  const base = new URL(config.endpoint);
  const host = config.virtualHost ? `${input.bucket}.${base.host}` : base.host;
  const prefix = base.pathname.replace(/\/$/, "");
  const path = config.virtualHost ? `${prefix}/${encode(input.key, true)}` : `${prefix}/${encode(input.bucket)}/${encode(input.key, true)}`;
  const now = input.now ?? new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${config.region}/s3/aws4_request`;
  const headers: Record<string, string> = { host, ...Object.fromEntries(Object.entries(input.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v).trim()])) };
  const signed = Object.keys(headers).sort();
  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKey}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(input.expires),
    "X-Amz-SignedHeaders": signed.join(";")
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encode(k)}=${encode(query[k])}`)
    .join("&");
  const canonical = [input.method, path, canonicalQuery, signed.map((k) => `${k}:${headers[k]}\n`).join(""), signed.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, hex(canonical)].join("\n");
  const key = hmac(hmac(hmac(hmac(`AWS4${config.secretKey}`, day), config.region), "s3"), "aws4_request");
  const signature = createHmac("sha256", key).update(toSign, "utf8").digest("hex");
  return `${base.protocol}//${host}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
