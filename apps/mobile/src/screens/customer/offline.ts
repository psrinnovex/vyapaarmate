import { useEffect, useRef } from "react";
import { router, usePathname } from "expo-router";
import { useSnapshot } from "@/sync";
import { routes } from "@/routes";

/** How long the connection must stay down before CA11 shows (a short blip shouldn't move the screen). */
export const OFFLINE_AFTER_MS = 5_000;

/**
 * Shows CA11 (You're offline) once per outage, after the phone has been without a connection for
 * a few seconds. Changes made meanwhile wait in the queue and send by themselves when it's back.
 */
export function useOfflinePage() {
  const { status } = useSnapshot();
  const pathname = usePathname();
  const shown = useRef(false);
  const where = useRef(pathname);
  useEffect(() => {
    where.current = pathname;
  }, [pathname]);
  useEffect(() => {
    if (status !== "offline") {
      if (status === "live") shown.current = false;
      return;
    }
    if (shown.current) return;
    const timer = setTimeout(() => {
      if (where.current === "/offline" || where.current.startsWith("/intro")) return;
      shown.current = true;
      router.push(routes.customer.offline);
    }, OFFLINE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [status]);
}
