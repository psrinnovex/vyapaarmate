"use client";

import { ShopLogo } from "@/ui/vm";
import { useSnapshot } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { COUNTER_SHOP, OwnerSync } from "./live";
import { useLogoOf } from "./settings-store";

/** The shop's signboard with its logo on the left, for the board it sits on. */
export function ShopSign({ size = 15 }: { size?: number }) {
  const shop = useLogoOf(useSnapshot().world.shops[COUNTER_SHOP], syncMode() === "remote");
  const logo = Math.round(shop?.local ? 22 + size * 2.15 : 20 + size);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0, visibility: shop ? undefined : "hidden" }}>
      <ShopLogo shop={shop} size={logo} cover monogram />
      <span className="board" style={{ minWidth: 0 }}>
        {shop?.local ? (
          <span className="loc" lang={shop.script} style={{ fontSize: size, overflowWrap: "anywhere" }}>
            {shop.local}
          </span>
        ) : null}
        <span className="en" style={{ fontSize: Math.max(12, size - 1), overflowWrap: "anywhere" }}>
          {shop?.name || "Your business"}
        </span>
      </span>
    </span>
  );
}

/** ShopSign for a page that is not connected to the shop yet. */
export function LiveShopSign({ size }: { size?: number }) {
  return (
    <OwnerSync>
      <ShopSign size={size} />
    </OwnerSync>
  );
}
