import { useEffect, useState, type ReactNode } from "react";
import { SyncProvider, useClient, useSnapshot } from "@shared/sync/react";
import { toast } from "@/ui/toast";
import { runtimeReady, startRuntime } from "./runtime";
import { reportError } from "./report";
import { startAccount } from "./account";

/**
 * Starts the app's sync device and puts it under every screen, so they can use useSnapshot,
 * useClient, useSyncEvents and Flash. Shows `fallback` (the splash) until the device is ready.
 */
export function SyncRoot({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const [ready, setReady] = useState(runtimeReady());
  useEffect(() => {
    let live = true;
    let retry: ReturnType<typeof setTimeout> | null = null;
    // A start that fails (storage busy, the keystore slow after a restore) is reported and tried
    // again, instead of leaving the splash up for good.
    const begin = () => {
      void startRuntime()
        .then(() => startAccount())
        .then(
          () => live && setReady(true),
          (error: unknown) => {
            reportError(error, "app start");
            if (live) retry = setTimeout(begin, 2_000);
          }
        );
    };
    begin();
    return () => {
      live = false;
      if (retry) clearTimeout(retry);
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
