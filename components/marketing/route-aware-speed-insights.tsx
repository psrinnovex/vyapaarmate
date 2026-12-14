"use client";

import { usePathname } from "@/ui/link";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useAnalyticsConsent } from "./marketing-tags-client";

/** Page speed is measured only for visitors who turned on visit measurement in Cookie choices (W22). */
export function RouteAwareSpeedInsights() {
  const pathname = usePathname();
  const consented = useAnalyticsConsent();
  if (!consented || pathname === "/account-deletion" || pathname?.startsWith("/mobile/") === true) return null;
  return <SpeedInsights />;
}
