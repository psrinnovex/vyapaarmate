"use client";

import { usePathname } from "next/navigation";
import { OwnerSync } from "./live";
import { useNewOrderAlert } from "./new-order";

function Alert() {
  return useNewOrderAlert().sheet;
}

/**
 * A customer's new order rings on every console page, not only the counter. The counter and the
 * orders board mount their own alert (their shortcuts pause while it is open), so it is skipped there.
 */
export function GlobalOrderAlert() {
  const path = usePathname();
  if (path === "/console" || path === "/console/orders" || path.endsWith("/new")) return null;
  return (
    <OwnerSync>
      <Alert />
    </OwnerSync>
  );
}
