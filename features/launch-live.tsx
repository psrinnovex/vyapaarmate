"use client";

import type { ComponentProps, ReactNode } from "react";
import Link from "@/ui/link";
import { cityWords } from "./cities";
import { launchDay, PRE_REGISTER, type PreKind } from "./launch";
import { usePlatform } from "./platform-live";
import { useNow } from "./sync/react";

/** What a landing page shows once VyapaarMate is open to everyone, and `before` it is (features/launch.ts). */
export function WhenOpen({ children, before = null }: { children: ReactNode; before?: ReactNode }) {
  return usePlatform().launch.open ? children : before;
}

/** `children` while VyapaarMate opens one city at a time, and `everywhere` once it is open all over India. */
export function WhileCities({ children, everywhere = null }: { children: ReactNode; everywhere?: ReactNode }) {
  return usePlatform().served.everywhere ? everywhere : children;
}

/** A link into the product; before launch it leads to pre-registration instead. */
export function StartLink({ who = "shop", before = "Pre-register", href, children, ...rest }: ComponentProps<typeof Link> & { who?: PreKind; before?: ReactNode }) {
  const { open } = usePlatform().launch;
  return (
    <Link {...rest} href={open ? href : `${PRE_REGISTER}?for=${who}`}>
      {open ? children : before}
    </Link>
  );
}

/** A sentence that names the open cities, like "Now onboarding shops in Bengaluru". */
export function InCities({ children }: { children: string }) {
  return <>{`${children} ${cityWords(usePlatform().served)}`}</>;
}

/** "Opening soon in Bengaluru", or with the day when the team set one. */
export function Opening() {
  const { launch: { day }, served } = usePlatform();
  const now = useNow();
  const told = now ? launchDay(day, now) : null;
  return <>{`${told ? `Opening ${told}` : "Opening soon"} in ${cityWords(served)}`}</>;
}
