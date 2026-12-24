"use client";

import { localKey } from "@/features/sync/demo-scope";
import { useSyncExternalStore } from "react";
import { guestKey } from "@/features/launch";

/**
 * The invitation, before launch: someone says which number or email they gave the team, and only when the
 * server finds it on the list do the sign-in choices and the shop form open. Kept for this tab, so it is
 * asked once. It opens forms, nothing else: codes and every API call check the list on the server again.
 */
const KEY = localKey("vyapaarmate.invited");
const listeners = new Set<() => void>();

/** Asks the server whether a number or email is on the team's list. */
export async function askInvited(who: string): Promise<boolean> {
  const res = await fetch("/api/v2/launch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ who }) }).catch(() => {
    throw new Error("No internet connection. Check it and try again.");
  });
  const data = (await res.json().catch(() => ({}))) as { in?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error ?? "That didn't go through. Try again in a moment");
  return data.in === true;
}

export function keepInvited(who: string) {
  try {
    sessionStorage.setItem(KEY, guestKey(who) ?? "");
  } catch {
    // Private window: asked again on the next page.
  }
  listeners.forEach((tell) => tell());
}

const read = () => {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** The invited number or email of this tab; "" when there is none, null until the page loads. */
export const useInvited = () => useSyncExternalStore<string | null>(listen, read, () => null);
