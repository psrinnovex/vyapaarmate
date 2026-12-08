"use client";

import { syncMode } from "@/features/sync/runtime";
import { LiveBillingAdmin } from "./billing-live";
import { PlansBoard } from "./plans";

/** A09: real plans and payments from billing on real data; the sample board in the demo. */
export function PlansScreen() {
  return syncMode() === "remote" ? <LiveBillingAdmin /> : <PlansBoard />;
}
