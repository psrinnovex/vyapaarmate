"use client";

import Link from "next/link";
import { toast } from "@/ui/vm";
import { setLocal } from "./shop-ops-store";

/** Signs the person out of this computer and goes to the sign-in page. */
export function SignOut() {
  return (
    <Link
      style={{ fontWeight: "600" }}
      href="/console/sign-in"
      transitionTypes={["nav-forward"]}
      onClick={() => {
        setLocal(() => ({ person: "Venkata", taps: {}, snoozed: {} }));
        toast("Signed out of this computer", { tone: "ok" });
      }}
    >
      Sign out
    </Link>
  );
}
