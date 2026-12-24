import { randomBytes } from "node:crypto";
import sharp, { type Sharp } from "sharp";
import { formatRef, mediaIdOf, parseRef, BLUR, widthsFor } from "@/features/media/ref";
import type { IconSize } from "@/features/festivals";
import { recordShopAudit } from "@/server/admin/audit";
import { requireTeamAction } from "@/server/admin/roles";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { teamCan } from "@/features/team";
import { accessIn, isStaffOf, type Grant } from "@/server/sync/visibility";
import { storage, type Area } from "./storage";

/**
 * Uploaded images. The device asks for a slot, uploads the original straight to storage, then
 * says it is done; the server checks what arrived, makes copies at a few widths (turned upright,
 * metadata such as location removed) as WebP and, for public photos, AVIF (about a quarter smaller
 * at the same clarity), a tiny blurred copy and the average colour, and deletes the original.
 * Photos are public; business documents stay private.
 */

export type Purpose = "shop-logo" | "shop-cover" | "shop-photo" | "item" | "avatar" | "document" | "app-icon";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const LIMIT_BYTES = 15 * 1024 * 1024;
const MAX_PIXELS = 50_000_000;

interface MediaRow {
  id: string;
  account_id: string | null;
  shop_id: string | null;
  purpose: Purpose;
  private: boolean;
  status: string;
  content_type: string;
  bytes: number;
  original_key: string;
  width: number | null;
  height: number | null;
  color: string | null;
}

function mayUseShop(grant: Grant, shopId: string | null) {
  return shopId !== null && isStaffOf(grant, shopId);
}

/** Someone on the team whose role reviews businesses reads their documents. */
const reviews = (grant: Grant) => teamCan(accessIn(grant), "shops.review");

export const DOCUMENT_LABELS = ["pan", "bank", "fssai", "gst", "clinic", "renewal"] as const;

export async function createUpload(grant: Grant, input: { purpose: Purpose; shopId: string | null; contentType: string; bytes: number; label?: string | null }) {
  if (!grant.accountId) throw new HttpError(401, "Sign in to upload photos.");
  const document = input.purpose === "document";
  const icon = input.purpose === "app-icon";
  if (icon) requireTeamAction(grant, "platform.look");
  if (input.purpose !== "avatar" && !icon && !document && !mayUseShop(grant, input.shopId)) throw new HttpError(403, "Only this business's people can add its photos.");
  // Documents: the business's people, or someone registering a business that has no id yet.
  if (document && input.shopId && !mayUseShop(grant, input.shopId)) throw new HttpError(403, "Only this business's people can add its documents.");
  const types = document ? [...IMAGE_TYPES, "application/pdf"] : IMAGE_TYPES;
  if (!types.includes(input.contentType)) throw new HttpError(415, document ? "Choose a photo (JPG, PNG or WebP) or a PDF." : "Choose a JPG, PNG or WebP photo.");
  if (input.bytes < 100) throw new HttpError(400, "This file is empty or damaged. Choose another photo or PDF.");
  if (input.bytes > LIMIT_BYTES) throw new HttpError(413, "Choose a file up to 15 MB.");
  const [recent] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.media WHERE account_id = $1 AND created_at > now() - interval '1 hour'", [grant.accountId]);
  if ((recent?.n ?? 0) >= 120) throw new HttpError(429, "That is a lot of uploads in an hour. Try again later.");

  const id = `m_${randomBytes(8).toString("hex")}`;
  const originalKey = `o/${id}`;
  const label = document && DOCUMENT_LABELS.includes(input.label as (typeof DOCUMENT_LABELS)[number]) ? input.label : null;
  await query("INSERT INTO vm.media (id, account_id, shop_id, purpose, private, content_type, bytes, original_key, label) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)", [
    id,
    grant.accountId,
    input.shopId,
    input.purpose,
    document,
    input.contentType,
    input.bytes,
    originalKey,
    label
  ]);
  return { id, upload: storage().uploadUrl(originalKey, input.contentType, input.bytes) };
}

function sniff(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

async function owned(grant: Grant, id: string) {
  const [row] = await query<MediaRow>("SELECT id, account_id, shop_id, purpose, private, status, content_type, bytes, original_key, width, height, color FROM vm.media WHERE id = $1", [id]);
  if (!row) throw new HttpError(404, "That upload was not found. Try again.");
  if (row.account_id !== grant.accountId && !mayUseShop(grant, row.shop_id)) throw new HttpError(403, "That upload belongs to someone else.");
  return row;
}

const refOf = (row: Pick<MediaRow, "id" | "width" | "height" | "color" | "private">) =>
  row.private ? `${row.id}.doc` : formatRef({ id: row.id, width: row.width ?? 1, height: row.height ?? 1, color: row.color ?? "#dfe3dc" });

/** An app icon's smallest side: phone home screens and app stores ask for this much. */
const ICON_LEAST = 512;
const ICON_MOST = 1024;

/** The middle square of a picture, see-through parts on white, kept exactly; `color` is its corner's, the tile behind the art. */
async function squareIcon(base: () => Sharp, shortest: number) {
  if (shortest < ICON_LEAST) throw new HttpError(400, `That picture is too small for an icon. Choose one at least ${ICON_LEAST} pixels on each side.`);
  const side = Math.min(ICON_MOST, shortest);
  const square = await base().resize({ width: side, height: side, fit: "cover" }).flatten({ background: "#ffffff" }).toColourspace("srgb").png().toBuffer();
  const [r, g, b] = await sharp(square).extract({ left: 1, top: 1, width: 1, height: 1 }).raw().toBuffer();
  return { side, file: await sharp(square).webp({ lossless: true, effort: 4 }).toBuffer(), color: [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("") };
}

/** Whether a reference is an icon the team uploaded that is ready to use. */
export async function iconReady(ref: string) {
  const icon = parseRef(ref);
  if (!icon) return false;
  const [row] = await query<MediaRow>("SELECT id, width, height, color, private FROM vm.media WHERE id = $1 AND purpose = 'app-icon' AND status = 'ready'", [icon.id]);
  return Boolean(row) && refOf(row) === ref;
}

/**
 * An uploaded icon as a PNG, which phones, browsers and email all take (storage keeps it as WebP).
 * "mask" leaves room for a launcher that cuts icons to a circle, with the picture's edges carried on outwards.
 */
export async function iconPng(ref: string, size: IconSize | 1024): Promise<Buffer | null> {
  if (!(await iconReady(ref))) return null;
  const { id, width } = parseRef(ref)!;
  const icon = sharp(await storage().read("public", `i/${id}/${width}.webp`));
  if (size !== "mask") return icon.resize(size, size).png().toBuffer();
  const [inner, room] = [412, 50];
  return icon.resize(inner, inner).extend({ top: room, bottom: room, left: room, right: room, extendWith: "copy" }).png().toBuffer();
}

/** Checks and processes an upload. Safe to call again: a finished upload answers with its result. */
export async function finishUpload(grant: Grant, id: string) {
  const row = await owned(grant, id);
  if (row.status === "ready") return { id, ref: refOf(row), width: row.width, height: row.height };
  if (row.status === "deleted") throw new HttpError(410, "That upload was removed.");
  const claimed = await query("UPDATE vm.media SET status = 'processing' WHERE id = $1 AND status IN ('pending', 'failed') RETURNING id", [id]);
  if (!claimed.length) throw new HttpError(409, "That upload is already being processed.");
  const store = storage();
  try {
    const size = await store.size("private", row.original_key);
    if (size === null) throw new HttpError(400, "The upload did not arrive. Try again.");
    if (size !== row.bytes) throw new HttpError(400, "The upload was cut short. Try again.");
    const original = await store.read("private", row.original_key);
    const kind = sniff(original);
    if (!kind || kind !== row.content_type) throw new HttpError(415, kind === null ? "That file is not a JPG, PNG, WebP or PDF." : "That file is not what it says it is. Choose the photo again.");
    const area: Area = row.private ? "private" : "public";
    const folder = row.private ? "d" : "i";

    if (kind === "application/pdf") {
      await store.write("private", `${folder}/${id}/document.pdf`, original, "application/pdf");
      await query("UPDATE vm.media SET status = 'ready', ready_at = now(), error = NULL WHERE id = $1", [id]);
      await store.remove("private", row.original_key);
      return { id, ref: `${id}.doc`, width: null, height: null };
    }

    const base = () => sharp(original, { limitInputPixels: MAX_PIXELS, failOn: "error" }).rotate();
    const meta = await base().metadata();
    const turned = (meta.orientation ?? 1) >= 5;
    const width = (turned ? meta.height : meta.width) ?? 0;
    const height = (turned ? meta.width : meta.height) ?? 0;
    if (!width || !height) throw new HttpError(415, "That photo could not be read. Choose another.");
    if (width < 120 || height < 120) throw new HttpError(400, "That photo is too small. Choose one at least 120 pixels wide.");
    if (row.purpose === "app-icon") {
      const icon = await squareIcon(base, Math.min(width, height));
      await store.write("public", `i/${id}/${icon.side}.webp`, icon.file, "image/webp");
      await query("UPDATE vm.media SET status = 'ready', ready_at = now(), width = $2, height = $2, variants = $3, color = $4, error = NULL WHERE id = $1", [id, icon.side, JSON.stringify({ [icon.side]: `i/${id}/${icon.side}.webp` }), icon.color]);
      await store.remove("private", row.original_key);
      return { id, ref: refOf({ ...row, width: icon.side, height: icon.side, color: icon.color }), width: icon.side, height: icon.side };
    }

    const widths = widthsFor(width);
    for (const w of widths) {
      // Output carries no metadata: no camera details, no location.
      const sized = () => base().resize({ width: w, withoutEnlargement: true });
      await store.write(area, `${folder}/${id}/${w}.webp`, await sized().webp({ quality: 80, effort: 4 }).toBuffer(), "image/webp");
      if (!row.private) await store.write(area, `${folder}/${id}/${w}.avif`, await sized().avif({ quality: 58, effort: 2 }).toBuffer(), "image/avif");
    }
    const tiny = await base().resize({ width: BLUR }).webp({ quality: 40 }).toBuffer();
    await store.write(area, `${folder}/${id}/${BLUR}.webp`, tiny, "image/webp");
    const { dominant } = await base().resize({ width: 64 }).stats();
    const color = [dominant.r, dominant.g, dominant.b].map((c) => c.toString(16).padStart(2, "0")).join("");
    await query(
      "UPDATE vm.media SET status = 'ready', ready_at = now(), width = $2, height = $3, variants = $4, placeholder = $5, color = $6, error = NULL WHERE id = $1",
      [id, width, height, JSON.stringify(Object.fromEntries(widths.map((w) => [w, `${folder}/${id}/${w}.webp`]))), `data:image/webp;base64,${tiny.toString("base64")}`, color]
    );
    await store.remove("private", row.original_key);
    return { id, ref: refOf({ ...row, width, height, color: `#${color}` }), width, height };
  } catch (error) {
    const message = error instanceof HttpError ? error.message : "That photo could not be processed. Try again.";
    await query("UPDATE vm.media SET status = 'failed', error = $2 WHERE id = $1", [id, message]);
    if (error instanceof HttpError) throw error;
    console.error("[media]", id, error);
    throw new HttpError(500, message);
  }
}

/** A business's documents (newest of each kind), for its owner and for reviewers. */
export async function listDocuments(grant: Grant, shopId: string) {
  if (!isStaffOf(grant, shopId) && !reviews(grant)) throw new HttpError(403, "You can't see this business's documents.");
  return query<{ id: string; label: string | null; content_type: string; created_at: Date }>(
    `SELECT DISTINCT ON (coalesce(label, id)) id, label, content_type, created_at
       FROM vm.media WHERE shop_id = $1 AND purpose = 'document' AND status = 'ready'
      ORDER BY coalesce(label, id), created_at DESC`,
    [shopId]
  );
}

/** A short link to a private document page (admins, and the business it belongs to). */
const DOC_WORDS: Record<string, string> = { pan: "PAN card", bank: "bank proof", fssai: "FSSAI certificate", gst: "GST certificate", clinic: "clinic registration", renewal: "renewed certificate" };

export async function privateUrl(grant: Grant, id: string, width: number | null) {
  const [row] = await query<MediaRow & { variants: Record<string, string>; label: string | null }>("SELECT id, account_id, shop_id, private, status, variants, label FROM vm.media WHERE id = $1", [id]);
  if (!row || row.status !== "ready") throw new HttpError(404, "That document was not found.");
  const own = row.account_id === grant.accountId || mayUseShop(grant, row.shop_id);
  if (!own && !reviews(grant)) throw new HttpError(403, "You can't open this document.");
  // Every look at a business's private document by the team goes in the audit log.
  // (An Admin counts as staff of every business, so only a file the teammate uploaded is left out.)
  if (grant.role === "admin" && row.account_id !== grant.accountId && row.shop_id) await recordShopAudit(grant, "document", `Opened the ${DOC_WORDS[row.label ?? ""] ?? "document"}`, row.shop_id);
  const sizes = Object.keys(row.variants).map(Number).sort((a, b) => a - b);
  const key = sizes.length ? row.variants[String(sizes.find((s) => s >= (width ?? 1280)) ?? sizes[sizes.length - 1])] : `d/${id}/document.pdf`;
  return { url: storage().signedUrl(key, 300), expiresIn: 300, pdf: !sizes.length };
}

/**
 * Photos named in a change must be finished uploads of the same business (or, while registering,
 * of the same person). Returns a problem to show, or null.
 */
export async function checkRefs(grant: Grant, shopId: string, values: unknown[]): Promise<string | null> {
  const ids = values.flat().filter((v): v is string => typeof v === "string" && v.length > 0);
  if (!ids.length) return null;
  const mediaIds = ids.map(mediaIdOf);
  if (mediaIds.some((m) => !m)) return "That photo was not uploaded. Choose it again.";
  const rows = await query<{ id: string; shop_id: string | null; account_id: string | null; status: string; private: boolean }>(
    "SELECT id, shop_id, account_id, status, private FROM vm.media WHERE id = ANY($1::text[])",
    [mediaIds]
  );
  for (const id of mediaIds) {
    const row = rows.find((r) => r.id === id);
    if (!row || row.status !== "ready" || row.private) return "That photo is still uploading or failed. Choose it again.";
    if (row.shop_id !== shopId && row.account_id !== grant.accountId && grant.role !== "admin") return "That photo belongs to another business.";
  }
  return null;
}
