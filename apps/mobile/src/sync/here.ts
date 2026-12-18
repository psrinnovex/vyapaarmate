import { useEffect, useState } from "react";
import { inIndia, type LatLng } from "@shared/geo";
import { prefs } from "./storage";

/**
 * Where this customer is, kept on the phone only (prefs "here"). The sync link sends the server a
 * rounded copy to find the shops whose reach covers it (features/geo, docs/reach.md).
 */
export interface Here extends LatLng {
  label: string;
  at: number;
  /** The phone's location, a typed area, or a pin set on the map. */
  how: "gps" | "area" | "map";
}

let current: Here | null | undefined;
const listeners = new Set<(here: Here | null) => void>();

function parse(raw: string | null): Here | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Here>;
    const here = { lat: Number(v.lat), lng: Number(v.lng), label: String(v.label ?? "").slice(0, 80), at: Number(v.at) || 0, how: v.how === "area" || v.how === "map" ? v.how : "gps" } as Here;
    return inIndia(here) ? here : null;
  } catch {
    return null;
  }
}

export async function loadHere(): Promise<Here | null> {
  if (current === undefined) current = parse(await prefs.get("here"));
  return current;
}

export async function saveHere(here: Here | null) {
  current = here;
  if (here) {
    await prefs.set("here", JSON.stringify(here));
    await prefs.set("area", here.label);
  } else await prefs.remove("here");
  for (const listener of listeners) listener(here);
}

export function onHere(listener: (here: Here | null) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The customer's place; undefined while it is read from storage. */
export function useHere(): Here | null | undefined {
  const [here, setHere] = useState<Here | null | undefined>(current);
  useEffect(() => {
    let live = true;
    void loadHere().then((h) => live && setHere(h));
    const off = onHere((h) => setHere(h));
    return () => {
      live = false;
      off();
    };
  }, []);
  return here;
}
