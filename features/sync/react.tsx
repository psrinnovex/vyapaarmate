"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { serverSnapshot, type Snapshot, type SyncClient } from "./client";
import { deviceClient } from "./runtime";
import type { SyncEvent } from "./model";

const ClientContext = createContext<SyncClient | null>(null);

/** Connects a part of the page to one device's sync client. */
export function SyncProvider({ device, children }: { device: string; children: ReactNode }) {
  const client = useMemo(() => deviceClient(device), [device]);
  useEffect(() => client.start(), [client]);
  return <ClientContext.Provider value={client}>{children}</ClientContext.Provider>;
}

export function useClient() {
  const client = useContext(ClientContext);
  if (!client) throw new Error("useClient needs a SyncProvider above it.");
  return client;
}

export function useSnapshot(): Snapshot {
  const client = useClient();
  return useSyncExternalStore(client.subscribe, client.getSnapshot, () => serverSnapshot);
}

export function useWorld() {
  return useSnapshot().world;
}

/** Calls `listener` for each confirmed event this device sees after mounting. */
export function useSyncEvents(listener: (event: SyncEvent, own: boolean) => void, deps: unknown[] = []) {
  const client = useClient();
  useEffect(() => client.onEvent(listener), [client, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A clock for "3 min ago" labels; ticks every `ms`. Zero until mounted, so server HTML matches. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [ms]);
  return now;
}

/** Wraps a value that another device just changed, washing it green once. */
export function Flash({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  const at = useSnapshot().flashes[id];
  return (
    <span key={at ?? 0} className={`${at ? "animate-flash-wash" : ""} rounded-[4px] ${className}`}>
      {children}
    </span>
  );
}
