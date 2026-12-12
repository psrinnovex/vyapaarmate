"use client";

import { usePathname, useRouter } from "next/navigation";
import { toast } from "@/ui/vm";
import { useSyncEvents } from "@/features/sync/react";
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

function SupportReplies() {
  const router = useRouter();
  const path = usePathname();
  useSyncEvents(
    (event, own) => {
      if (own || event.kind !== "ticket.replied" || !event.summary.startsWith("Support replied")) return;
      if (path === "/console/help") toast(event.summary, { tone: "info" });
      else toast(event.summary, { tone: "info", ms: 8000, action: { label: "Read", onClick: () => router.push("/console/help") } });
    },
    [path]
  );
  return null;
}

/** On every console page: a reply from VyapaarMate support shows the moment it is sent. */
export function SupportWatch() {
  return (
    <OwnerSync>
      <SupportReplies />
    </OwnerSync>
  );
}
