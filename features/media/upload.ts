/**
 * Uploading a photo or document from a device: shrink it on the device (turned upright, at most
 * 2048 px, 1600 for a menu item, WebP or JPEG), ask the server for a slot, upload straight to
 * storage with progress and retries, then let the server check it and make the sizes. Shared by
 * the website and the apps.
 */

import { uploadEdge } from "./ref";

export type Purpose = "shop-logo" | "shop-cover" | "shop-photo" | "item" | "avatar" | "document" | "app-icon";

export interface Progress {
  stage: "preparing" | "uploading" | "processing";
  /** 0 to 1 across the whole upload. */
  value: number;
}

export interface Uploaded {
  id: string;
  /** What rows store: "m_<id>.<w>x<h>.<colour>" for photos, "m_<id>.doc" for documents. */
  ref: string;
}

export class UploadError extends Error {
  constructor(
    message: string,
    readonly retry: boolean
  ) {
    super(message);
  }
}

export interface UploadOptions {
  purpose: Purpose;
  shopId?: string | null;
  /** For documents: which one (pan, bank, fssai, gst, clinic, renewal). */
  label?: string;
  onProgress?: (progress: Progress) => void;
  signal?: AbortSignal;
  /** API origin ("" on the website). */
  base?: string;
  /** Extra headers (the apps send their bearer token and device id). */
  headers?: () => Record<string, string>;
}

const MAX_EDGE = 2048;
const IMAGE = /^image\/(jpeg|png|webp|heic|heif)$/;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function webDevice() {
  try {
    return localStorage.getItem("vm.device") ?? "";
  } catch {
    return "";
  }
}

/** Shrinks and re-encodes a photo on the device. Documents (PDF) pass through. */
export async function preparePhoto(file: Blob, maxEdge = MAX_EDGE, quality = 0.86): Promise<Blob> {
  if (file.type === "application/pdf") return file;
  if (file.type && !IMAGE.test(file.type)) throw new UploadError("Choose a JPG, PNG or WebP photo.", false);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    throw new UploadError("This phone can't read that photo. Choose a JPG or PNG.", false);
  }
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!context) return file;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string, quality: number): Promise<Blob | null> =>
    "convertToBlob" in canvas ? canvas.convertToBlob({ type, quality }).catch(() => null) : new Promise((resolve) => (canvas as HTMLCanvasElement).toBlob(resolve, type, quality));
  const webp = await encode("image/webp", quality);
  if (webp && webp.type === "image/webp") return webp;
  return (await encode("image/jpeg", quality)) ?? file;
}

/**
 * A photo kept on the device (the demo keeps photos in the browser), shrunk to `maxEdge` as WebP:
 * a small file that stays sharp at the size it is shown.
 */
export async function photoDataUrl(file: Blob, maxEdge: number): Promise<string> {
  const blob = await preparePhoto(file, maxEdge, 0.8);
  if (blob === file && file.size > 1024 * 1024) throw new UploadError("That photo is too large. Choose a smaller one.", false);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new UploadError("We couldn't read that photo. Try another one.", false));
    reader.readAsDataURL(blob);
  });
}

async function call<T>(options: UploadOptions, path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${options.base ?? ""}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-vm-device": webDevice(), ...(options.headers?.() ?? {}) },
      body: JSON.stringify(body),
      credentials: "include",
      signal: options.signal
    });
  } catch {
    throw new UploadError("No internet connection. Check it and try again.", true);
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new UploadError(data.error ?? "The upload failed. Try again.", response.status >= 500 || response.status === 409);
  return data;
}

function put(url: string, headers: Record<string, string>, blob: Blob, onProgress: (fraction: number) => void, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new UploadError(xhr.status === 403 ? "The upload link expired. Try again." : "The upload failed. Try again.", xhr.status >= 500 || xhr.status === 403)));
    xhr.onerror = () => reject(new UploadError("The connection dropped during the upload. Try again.", true));
    xhr.ontimeout = xhr.onerror;
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.onabort = () => reject(new UploadError("Upload cancelled.", false));
    xhr.send(blob);
  });
}

/** Uploads a photo (or a PDF, for documents). Retries a dropped connection up to three times. */
export async function uploadMedia(file: Blob, options: UploadOptions): Promise<Uploaded> {
  const report = (stage: Progress["stage"], value: number) => options.onProgress?.({ stage, value });
  report("preparing", 0.02);
  // An icon's flat colours go up as they are: shrinking on the device would blur its edges.
  const blob = options.purpose === "app-icon" && /^image\/(jpeg|png|webp)$/.test(file.type) ? file : await preparePhoto(file, uploadEdge(options.purpose));
  const contentType = blob.type || "image/jpeg";
  for (let attempt = 0; ; attempt++) {
    try {
      report("uploading", 0.05);
      const slot = await call<{ id: string; upload: { url: string; method: "PUT"; headers: Record<string, string> } }>(options, "/api/v2/media", {
        purpose: options.purpose,
        shopId: options.shopId ?? null,
        label: options.label ?? null,
        contentType,
        bytes: blob.size
      });
      const target = slot.upload.url.startsWith("/") ? `${options.base ?? ""}${slot.upload.url}` : slot.upload.url;
      await put(target, slot.upload.headers, blob, (fraction) => report("uploading", 0.05 + fraction * 0.8), options.signal);
      report("processing", 0.9);
      const done = await call<{ id: string; ref: string }>(options, `/api/v2/media/${slot.id}/done`, {});
      report("processing", 1);
      return { id: done.id, ref: done.ref };
    } catch (error) {
      const retry = error instanceof UploadError ? error.retry : true;
      if (!retry || attempt >= 2 || options.signal?.aborted) throw error instanceof UploadError ? error : new UploadError("The upload failed. Try again.", true);
      await sleep(800 * 2 ** attempt);
    }
  }
}

/** A short link to open a private document (5 minutes). */
export async function documentUrl(id: string, base = "", headers?: () => Record<string, string>) {
  const response = await fetch(`${base}/api/v2/media/${id}/url`, { headers: { "x-vm-device": webDevice(), ...(headers?.() ?? {}) }, credentials: "include" });
  const data = (await response.json().catch(() => ({}))) as { url?: string; pdf?: boolean; error?: string };
  if (!response.ok || !data.url) throw new UploadError(data.error ?? "That document could not be opened.", false);
  return { url: data.url.startsWith("/") ? `${base}${data.url}` : data.url, pdf: Boolean(data.pdf) };
}
