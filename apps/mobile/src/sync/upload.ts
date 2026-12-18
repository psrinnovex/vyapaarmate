import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { uploadEdge } from "@shared/media/ref";
import { API_URL } from "./config";
import { appFetch, authHeaders } from "./runtime";

/**
 * Photos and documents from the phone: pick (camera, photo library, or a PDF), shrink on the phone
 * (upright, at most 2048 px, WebP or JPEG at 0.86), then the same three calls as the website
 * (features/media/upload.ts): ask for a slot, PUT the bytes with progress, mark it done. A dropped
 * connection is retried up to three times. Rows then store the returned ref ("m_<id>.<w>x<h>.<colour>").
 */

export type Purpose = "shop-logo" | "shop-cover" | "shop-photo" | "item" | "avatar" | "document";

export interface Picked {
  uri: string;
  /** MIME type: image/jpeg, image/webp, application/pdf... */
  type: string;
  name: string;
  width?: number;
  height?: number;
}

export interface Progress {
  stage: "preparing" | "uploading" | "processing";
  /** 0 to 1 across the whole upload. */
  value: number;
}

export interface Uploaded {
  id: string;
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
}

const MAX_EDGE = uploadEdge("photo");
const QUALITY = 0.86;

// ---------- Picking ----------

/** Takes a photo or picks one from the library. Null when the person cancels; throws when the camera is refused. */
export async function pickPhoto(source: "camera" | "library"): Promise<Picked | null> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new UploadError("Allow the camera in your phone's settings to take a photo.", false);
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, exif: false };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, type: asset.mimeType ?? "image/jpeg", name: asset.fileName ?? "photo.jpg", width: asset.width, height: asset.height };
}

/** Picks a business document: a PDF or a photo of it. */
export async function pickDocument(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"], copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, type: asset.mimeType ?? (asset.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"), name: asset.name };
}

// ---------- Shrinking ----------

/** Re-encodes a photo upright at most 2048 px on its long edge (1600 for a menu item), as WebP (JPEG where WebP fails). PDFs pass through. */
export async function shrinkPhoto(file: Picked, maxEdge = MAX_EDGE): Promise<Picked> {
  if (file.type === "application/pdf") return file;
  if (!/^image\//.test(file.type)) throw new UploadError("Choose a JPG, PNG or WebP photo.", false);
  try {
    const context = ImageManipulator.manipulate(file.uri);
    // A 50 to 200 megapixel camera photo held at full size can run the phone out of memory: when
    // the picker said how big it is, shrink in the first pass.
    if (file.width && file.height && Math.max(file.width, file.height) > maxEdge) {
      context.resize(file.width >= file.height ? { width: maxEdge, height: null } : { width: null, height: maxEdge });
    }
    let image = await context.renderAsync();
    const long = Math.max(image.width, image.height);
    if (long > maxEdge) {
      context.resize(image.width >= image.height ? { width: maxEdge, height: null } : { width: null, height: maxEdge });
      image = await context.renderAsync();
    }
    const save = async (format: SaveFormat, type: string) => {
      const saved = await image.saveAsync({ format, compress: QUALITY });
      return { uri: saved.uri, type, name: file.name.replace(/\.\w+$/, format === SaveFormat.WEBP ? ".webp" : ".jpg"), width: saved.width, height: saved.height };
    };
    return await save(SaveFormat.WEBP, "image/webp").catch(() => save(SaveFormat.JPEG, "image/jpeg"));
  } catch {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    throw new UploadError("This phone can't read that photo. Choose a JPG or PNG.", false);
  }
}

// ---------- Uploading ----------

export interface UploadDeps {
  call<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T>;
  put(url: string, headers: Record<string, string>, body: Blob, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<void>;
  read(file: Picked): Promise<Blob>;
  sleep(ms: number): Promise<void>;
}

async function call<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await appFetch(`${API_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify(body), signal });
  } catch {
    throw new UploadError("No internet connection. Check it and try again.", true);
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new UploadError(data.error ?? "The upload failed. Try again.", response.status >= 500 || response.status === 409);
  return data;
}

function put(url: string, headers: Record<string, string>, body: Blob, onProgress: (fraction: number) => void, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new UploadError(xhr.status === 403 ? "The upload link expired. Try again." : "The upload failed. Try again.", xhr.status >= 500 || xhr.status === 403));
    xhr.onerror = () => reject(new UploadError("The connection dropped during the upload. Try again.", true));
    xhr.ontimeout = xhr.onerror;
    xhr.onabort = () => reject(new UploadError("Upload cancelled.", false));
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(body);
  });
}

const defaults: UploadDeps = {
  call,
  put,
  read: async (file) => (await fetch(file.uri)).blob(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** The three calls, with retries. `deps` is for tests. */
export async function sendMedia(file: Picked, options: UploadOptions, deps: UploadDeps = defaults): Promise<Uploaded> {
  const report = (stage: Progress["stage"], value: number) => options.onProgress?.({ stage, value });
  const blob = await deps.read(file);
  const contentType = file.type || blob.type || "image/jpeg";
  for (let attempt = 0; ; attempt++) {
    try {
      report("uploading", 0.05);
      const slot = await deps.call<{ id: string; upload: { url: string; method: "PUT"; headers: Record<string, string> } }>(
        "/api/v2/media",
        { purpose: options.purpose, shopId: options.shopId ?? null, label: options.label ?? null, contentType, bytes: blob.size },
        options.signal
      );
      // The slot is a signed link (to storage, or to the API's own store in development).
      const target = slot.upload.url.startsWith("/") ? `${API_URL}${slot.upload.url}` : slot.upload.url;
      await deps.put(target, slot.upload.headers, blob, (fraction) => report("uploading", 0.05 + fraction * 0.8), options.signal);
      report("processing", 0.9);
      const done = await deps.call<{ id: string; ref: string }>(`/api/v2/media/${slot.id}/done`, {}, options.signal);
      report("processing", 1);
      return { id: done.id, ref: done.ref };
    } catch (error) {
      const retry = error instanceof UploadError ? error.retry : true;
      if (!retry || attempt >= 2 || options.signal?.aborted) throw error instanceof UploadError ? error : new UploadError("The upload failed. Try again.", true);
      await deps.sleep(800 * 2 ** attempt);
    }
  }
}

/** Shrinks then uploads a picked photo or document. */
export async function uploadMedia(file: Picked, options: UploadOptions): Promise<Uploaded> {
  options.onProgress?.({ stage: "preparing", value: 0.02 });
  const ready = await shrinkPhoto(file, uploadEdge(options.purpose));
  return sendMedia(ready, options);
}

// ---------- The hook ----------

export interface PhotoUploadState {
  status: "idle" | "uploading" | "done" | "failed";
  /** 0 to 1. */
  progress: number;
  stage: Progress["stage"] | null;
  error: string | null;
  /** The on-device photo, shown while it uploads (a Photo `value`). */
  preview: string | null;
  /** The stored ref once done. */
  ref: string | null;
}

const IDLE: PhotoUploadState = { status: "idle", progress: 0, stage: null, error: null, preview: null, ref: null };

/**
 * Picks and uploads a photo for a purpose: shows the on-device preview at once, reports progress,
 * and keeps the file so "Try again" works after a dropped connection. `pick` and `upload` resolve
 * to the stored ref (null when cancelled or failed).
 */
export function usePhotoUpload(purpose: Purpose, shopId: string | null, label?: string) {
  const [state, setState] = useState<PhotoUploadState>(IDLE);
  const last = useRef<Picked | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const upload = useCallback(
    async (file: Picked): Promise<string | null> => {
      last.current = file;
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setState({ ...IDLE, status: "uploading", stage: "preparing", preview: file.type.startsWith("image/") ? file.uri : null });
      try {
        const { ref } = await uploadMedia(file, { purpose, shopId, label, signal: controller.signal, onProgress: (p) => setState((old) => ({ ...old, progress: p.value, stage: p.stage })) });
        setState((old) => ({ ...old, status: "done", progress: 1, stage: null, ref }));
        return ref;
      } catch (error) {
        if (controller.signal.aborted) return null;
        setState((old) => ({ ...old, status: "failed", stage: null, error: error instanceof UploadError ? error.message : "The upload failed. Try again." }));
        return null;
      }
    },
    [purpose, shopId, label]
  );

  const pick = useCallback(
    async (source: "camera" | "library" | "document"): Promise<string | null> => {
      try {
        const file = source === "document" ? await pickDocument() : await pickPhoto(Platform.OS === "web" ? "library" : source);
        return file ? upload(file) : null;
      } catch (error) {
        setState({ ...IDLE, status: "failed", error: error instanceof Error ? error.message : "That didn't work. Try again." });
        return null;
      }
    },
    [upload]
  );

  const retry = useCallback(() => (last.current ? upload(last.current) : Promise.resolve(null)), [upload]);
  const reset = useCallback(() => {
    abort.current?.abort();
    setState(IDLE);
  }, []);
  return { state, pick, upload, retry, reset };
}
