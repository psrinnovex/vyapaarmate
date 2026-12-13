"use client";

import { demoStop, useRouter } from "@/ui/link";
import { Act, toast } from "@/ui/vm";
import { SIGN_OUT_NOTE } from "@/features/sync/demo-scope";
import { signOut } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { setLocal } from "./shop-ops-store";

/**
 * Signs the person out of this computer: ends the session on the server, forgets who was at the
 * counter, and replaces the page with sign-in, so Back can't open the console again (the demo
 * stays signed in).
 */
export function SignOut() {
  const router = useRouter();
  return (
    <Act
      style={{ fontWeight: "600" }}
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
