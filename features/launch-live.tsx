"use client";

import type { ComponentProps, ReactNode } from "react";
import Link from "@/ui/link";
import { launchDay, PRE_REGISTER, type PreKind } from "./launch";
import { usePlatform } from "./platform-live";
import { useNow } from "./sync/react";

/** What a landing page shows once VyapaarMate is open to everyone, and `before` it is (features/launch.ts). */
export function WhenOpen({ children, before = null }: { children: ReactNode; before?: ReactNode }) {
  return usePlatform().launch.open ? children : before;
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

/** "Opening soon", or the day when the team set one. */
export function Opening({ place = "" }: { place?: string }) {
  const { day } = usePlatform().launch;
  const now = useNow();
  const told = now ? launchDay(day, now) : null;
  return <>{`${told ? `Opening ${told}` : "Opening soon"}${place}`}</>;
}
