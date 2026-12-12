"use client";

import { ShopMark } from "@/ui/vm";
import { useSnapshot } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { COUNTER_SHOP, OwnerSync } from "./live";
import { useLogoOf } from "./settings-store";

/** The shop's logo with its name beside it, for the board it sits on. */
export function ShopSign({ size = 15 }: { size?: number }) {
  const shop = useLogoOf(useSnapshot().world.shops[COUNTER_SHOP], syncMode() === "remote");
  return <ShopMark shop={shop} size={size} cover monogram />;
}

/** ShopSign for a page that is not connected to the shop yet. */
export function LiveShopSign({ size }: { size?: number }) {
  return (
    <OwnerSync>
      <ShopSign size={size} />
    </OwnerSync>
  );
}
