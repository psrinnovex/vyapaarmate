import { useEffect, useState, type ReactNode } from "react";
import { SyncProvider, useClient, useSnapshot } from "@shared/sync/react";
import { toast } from "@/ui/toast";
import { runtimeReady, startRuntime } from "./runtime";
import { startAccount } from "./account";

/**
 * Starts the app's sync device and puts it under every screen, so they can use useSnapshot,
 * useClient, useSyncEvents and Flash. Shows `fallback` (the splash) until the device is ready.
 */
export function SyncRoot({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const [ready, setReady] = useState(runtimeReady());
  useEffect(() => {
    let live = true;
    void startRuntime()
      .then(() => startAccount())
      .then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  if (!ready) return <>{fallback}</>;
  return (
    <SyncProvider device="app">
      <SyncNotices />
      {children}
    </SyncProvider>
  );
}

/** Turns the sync engine's refusals ("Masala dosa just sold out") into toasts. */
function SyncNotices() {
  const client = useClient();
  const { notices } = useSnapshot();
  useEffect(() => {
    for (const notice of notices) {
      toast(notice.text, { tone: notice.tone === "error" ? "bad" : notice.tone === "success" ? "ok" : "info" });
      client.dismiss(notice.id);
    }
  }, [notices, client]);
  return null;
}
