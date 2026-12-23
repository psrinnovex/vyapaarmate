"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSyncEvents } from "@/features/sync/react";
import type { AuditEntry, Teammate, TeamRole } from "@/features/team";

/** Calls a team console endpoint; the server's refusal becomes the error's message. */
export async function adminCall<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<T> {
  const res = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin", cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again in a moment.");
  return data;
}

/** Loads on mount, again every `ms` while the tab is in view, and whenever `reload` is called. */
function useLoaded<T>(path: string, pick: (data: never) => T, ms: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pickRef = useRef(pick);
  const reload = useCallback(() => {
    adminCall<never>(path)
      .then((d) => (setData(pickRef.current(d)), setError(null)))
      .catch((e: Error) => setError(e.message));
  }, [path]);
  useEffect(() => {
    reload();
    const timer = window.setInterval(() => document.visibilityState === "visible" && reload(), ms);
    return () => window.clearInterval(timer);
  }, [reload, ms]);
  return { data, error, reload };
}

/** Any team console read: loaded now, every `ms` while in view, and on `reload`. */
export function useAdminGet<T>(path: string, ms = 30_000) {
  return useLoaded<T>(path, (d: T) => d, ms);
}

/** The team and what each role may do, refreshed every 30 seconds and after each change made here. */
export function useTeam() {
  const { data, error, reload } = useLoaded<{ team: Teammate[]; roles: TeamRole[] }>("/api/v2/admin/team", (d: { team: Teammate[]; roles: TeamRole[] }) => d, 30_000);
  return { team: data?.team ?? null, roles: data?.roles ?? null, error, reload };
}

/**
 * The audit log for the last `days` days. Teammates' changes through sync arrive as live events,
 * so the log reloads a moment after each one; other entries show within 15 seconds.
 */
export function useAuditLog(days: number, shopId?: string) {
  const { data, error, reload } = useLoaded<AuditEntry[]>(`/api/v2/admin/audit?days=${days}${shopId ? `&shop=${encodeURIComponent(shopId)}` : ""}`, (d: { entries: AuditEntry[] }) => d.entries, 15_000);
  useReloadOnSync(reload);
  return { entries: data, error, reload };
}

/** A team console read that also reloads a moment after each live sync event, so it keeps up with changes. */
export function useAdminLive<T>(path: string, ms = 15_000) {
  const { data, error, reload } = useLoaded<T>(path, (d: T) => d, ms);
  useReloadOnSync(reload);
  return { data, error, reload };
}

function useReloadOnSync(reload: () => void) {
  const soon = useRef<number | null>(null);
  useSyncEvents(() => {
    if (soon.current) window.clearTimeout(soon.current);
    soon.current = window.setTimeout(reload, 800);
  }, [reload]);
  useEffect(() => () => void (soon.current && window.clearTimeout(soon.current)), []);
}

/** Writes a download from the console in the audit log. */
export function auditExport(what: string) {
  void adminCall("/api/v2/admin/audit", "POST", { what }).catch(() => undefined);
}
