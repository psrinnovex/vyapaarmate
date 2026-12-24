"use client";

import { useState } from "react";
import { usePathname } from "@/ui/link";
import { iconFor, iconPath } from "./festivals";
import type { AppName } from "./platform";
import { usePlatform, useShownAt } from "./platform-live";
import { useNow } from "./sync/react";

const OWN = "/brand/mark-on-light.webp";

/** The VyapaarMate mark, or the icon the team chose for this app or the festival (features/festivals.ts), live. */
export function BrandMark({ app = "customer", size, className }: { app?: AppName; size: number; className?: string }) {
  const icon = iconFor(app, useShownAt(), usePlatform());
  // A picture that doesn't load leaves our own mark, never an empty space.
  const [broken, setBroken] = useState("");
  const src = icon && icon !== broken ? iconPath(app, icon) : OWN;
  return <img src={src} alt="" width={size} height={size} className={className} style={{ width: size, height: size, flexShrink: 0, borderRadius: src === OWN ? undefined : Math.round(size * 0.22) }} onError={() => icon && setBroken(icon)} />;
}

/** The browser tab's icon: the business icon on the counter and while registering, the customer icon elsewhere, our own for the team. */
export function AppIconLinks() {
  const path = usePathname();
  const app: AppName = /^(\/demo)?\/(console|join)(\/|$)/.test(path) ? "business" : "customer";
  const facts = usePlatform();
  const now = useNow();
  // 0 until the page loads, so a page kept by a search engine or a browser has the everyday icon, not a past festival's.
  const icon = /^(\/demo)?\/admin(\/|$)/.test(path) ? null : iconFor(app, now, facts);
  // A copy on a phone's home screen stays as it was added, so that one is always the everyday icon.
  const everyday = facts.icons.customer;
  return (
    <>
      {icon ? (
        <link key={icon} rel="icon" type="image/png" sizes="192x192" href={iconPath(app, icon)} />
      ) : (
        <>
          <link key="svg" rel="icon" type="image/svg+xml" href="/icon.svg" />
          <link key="png" rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        </>
      )}
      <link key={`apple-${everyday}`} rel="apple-touch-icon" sizes="180x180" href={everyday ? iconPath("customer", everyday) : "/icons/apple-touch-icon.png"} />
    </>
  );
}
