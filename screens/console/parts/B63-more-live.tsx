"use client";

import { demoStop, useRouter } from "@/ui/link";
import { Act, toast } from "@/ui/vm";
import { SIGN_OUT_NOTE } from "@/features/sync/demo-scope";
import { signOut } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { useSnapshot } from "@/features/sync/react";
import { planLine } from "@/features/plan-line";
import { setLocal } from "./shop-ops-store";
import { COUNTER_SHOP, OwnerSync } from "./live";

/**
 * Signs the person out of this computer: ends the session on the server, forgets who was at the
 * counter, and replaces the page with sign-in, so Back can't open the console again (the demo
 * stays signed in).
 */
export function SignOut() {
  const router = useRouter();
  return (
    <Act
      style={{ fontWeight: "600", color: "#c21f1f" }}
      onClick={async () => {
        if (demoStop(SIGN_OUT_NOTE)) return;
        setLocal(() => ({ person: "Venkata", taps: {}, snoozed: {} }));
        if (syncMode() === "remote") await signOut();
        toast("Signed out of this computer", { tone: "ok" });
        router.replace("/console/sign-in", { transitionTypes: ["nav-forward"] });
      }}
    >
      Sign out
    </Act>
  );
}

/** The shop's plan under Plan and billing; the demo shows the founding offer, as its Plan page does. */
export function PlanLine() {
  return (
    <OwnerSync>
      <Plan />
    </OwnerSync>
  );
}

function Plan() {
  // nothing until the shop is here, so the page drawn on the server and in the browser agree
  const shop = useSnapshot().world.shops[COUNTER_SHOP];
  if (!shop) return null;
  return <>{syncMode() === "remote" ? planLine(shop) : "Pro, free till 26 Feb"}</>;
}
