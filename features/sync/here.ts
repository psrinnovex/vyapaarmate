import { inIndia, type LatLng } from "../geo";
import { localKey } from "./demo-scope";

/**
 * Where this customer is, kept on this browser only (localStorage). The sync link sends the
 * server a rounded copy to find the shops whose reach covers it (features/geo, docs/reach.md).
 * No React here: the sync runtime imports this and is itself imported by server components; the
 * hook lives in ./use-here.
 */
export interface Here extends LatLng {
  /** "Benz Circle, Vijayawada", or "Your location" from the phone's GPS. */
  label: string;
  at: number;
  how: "gps" | "area";
}

const KEY = localKey("vm.here.v1");
const listeners = new Set<(here: Here | null) => void>();
let lastRaw: string | null | undefined;
let lastValue: Here | null = null;

function parse(raw: string | null): Here | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Here>;
    const here = { lat: Number(v.lat), lng: Number(v.lng), label: String(v.label ?? "").slice(0, 80), at: Number(v.at) || 0, how: v.how === "area" ? "area" : "gps" } as Here;
    return inIndia(here) ? here : null;
  } catch {
    return null;
  }
}

export function readHere(): Here | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastValue = parse(raw);
  }
  return lastValue;
}

export function saveHere(here: Here | null) {
  try {
    if (here) window.localStorage.setItem(KEY, JSON.stringify(here));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private mode: kept for this visit only.
    lastRaw = here ? JSON.stringify(here) : null;
    lastValue = here;
  }
  const now = readHere();
  for (const listener of listeners) listener(now);
}

export function onHere(listener: (here: Here | null) => void) {
  listeners.add(listener);
  const storage = (event: StorageEvent) => event.key === KEY && listener(readHere());
  if (typeof window !== "undefined") window.addEventListener("storage", storage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", storage);
  };
}

/** This browser's position, once; a plain message when it can't be read. */
export function readPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("This browser can't share its location. Choose your area instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const place = { lat: p.coords.latitude, lng: p.coords.longitude };
        if (inIndia(place)) resolve(place);
        else reject(new Error("VyapaarMate works in India for now. Choose your area instead."));
      },
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? "Location is blocked for this site. Allow it in the browser's site settings, or choose your area."
              : "We couldn't read your location. Turn on location and try again, or choose your area."
          )
        ),
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 15_000 }
    );
  });
}

/** Whether the browser already allows location (so the place can be refreshed without asking). */
export async function locationAllowed() {
  try {
    const state = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    return state?.state === "granted";
  } catch {
    return false;
  }
}
