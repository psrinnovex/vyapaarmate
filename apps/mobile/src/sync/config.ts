import Constants from "expo-constants";

/**
 * Build-time settings. EXPO_PUBLIC_* values are inlined when the app is bundled; APP_VARIANT is
 * read by app.config.ts and reaches the app as `extra.variant`.
 */
export type Variant = "customer" | "business";

export const VARIANT: Variant = Constants.expoConfig?.extra?.variant === "business" ? "business" : "customer";

/** The API origin: https, or plain http only for a server on this computer or the local network. */
export function apiOrigin(value: string | undefined) {
  const url = new URL((value || "https://www.vyapaarmate.com").trim());
  const local = /^(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) throw new Error("EXPO_PUBLIC_API_URL must use https outside local development.");
  return url.origin;
}

export const API_URL = apiOrigin(process.env.EXPO_PUBLIC_API_URL);

/** "demo" runs every screen on the in-memory demo server (features/sync/hub.ts); "remote" uses the API. */
export const SYNC_MODE: "demo" | "remote" = process.env.EXPO_PUBLIC_SYNC_MODE === "demo" ? "demo" : "remote";

/** Where public photo sizes are served from (a CDN in production, the API otherwise). */
export const MEDIA_BASE = (process.env.EXPO_PUBLIC_MEDIA_BASE || `${API_URL}/api/v2/media/file/public`).replace(/\/$/, "");
