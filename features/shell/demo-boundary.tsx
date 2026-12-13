"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { DEMO, demoDocument, isDemoPath } from "@/features/sync/demo-scope";

/**
 * Keeps the demo and the real site apart (features/sync/demo-scope.ts): when this page moves
 * between a demo address and a real one without loading, it loads fresh, so each side starts on
 * its own data. Links already do this; this catches the rest, such as a redirect.
 */
export function DemoBoundary() {
  const path = usePathname();
  useEffect(() => {
    if (path !== DEMO && demoDocument !== isDemoPath(path)) window.location.reload();
  }, [path]);
  return null;
}
