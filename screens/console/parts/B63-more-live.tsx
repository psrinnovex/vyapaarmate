"use client";

import Link, { demoStop } from "@/ui/link";
import { toast } from "@/ui/vm";
import { SIGN_OUT_NOTE } from "@/features/sync/demo-scope";
import { setLocal } from "./shop-ops-store";

/** Signs the person out of this computer and goes to the sign-in page (the demo stays signed in). */
export function SignOut() {
  return (
    <Link
      style={{ fontWeight: "600" }}
      href="/console/sign-in"
      transitionTypes={["nav-forward"]}
      onClick={(event) => {
        if (demoStop(SIGN_OUT_NOTE)) return event.preventDefault();
        setLocal(() => ({ person: "Venkata", taps: {}, snoozed: {} }));
        toast("Signed out of this computer", { tone: "ok" });
      }}
    >
      Sign out
    </Link>
  );
}
