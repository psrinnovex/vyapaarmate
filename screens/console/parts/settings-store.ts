"use client";

import { createStore } from "@/screens/join/parts/store";

type Saved = Record<string, Record<string, unknown>>;
/** Every settings board's saved answers, by board id (kept on this device). */
export const settingsStore = createStore<Saved>("vm.settings.v1", {});

/**
 * The shop's logo as this device shows it: the uploaded one, or in the demo the picture picked in
 * Shop profile, which stays on this device.
 */
export function useLogoOf<T extends { logo?: string | null }>(shop: T | null | undefined, remote: boolean): T | null | undefined {
  const saved = settingsStore.use().B41 as { photoLogo?: unknown } | undefined;
  if (!shop || shop.logo || remote) return shop;
  const picked = typeof saved?.photoLogo === "string" && saved.photoLogo ? saved.photoLogo : null;
  return picked ? { ...shop, logo: picked } : shop;
}
