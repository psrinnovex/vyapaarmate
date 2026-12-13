"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { demoDocument } from "@/features/sync/demo-scope";
import Link from "@/ui/link";

const noChange = () => () => {};

/**
 * Demo screens draw only in a page that opened under /demo, after it loads: the server cannot see
 * the sample data in this browser. A page that reached here from a real page loads fresh first
 * (DemoBoundary), so real data never shows inside the demo.
 */
export function DemoGate({ children }: { children: ReactNode }) {
  const loaded = useSyncExternalStore(noChange, () => true, () => false);
  return (
    <>
      <div className="demo-ribbon" role="note">
        <span>Demo with sample data, nothing here is saved or sent</span>
        <Link href="/demo">Other demos</Link>
        <Link href="/">Go to VyapaarMate</Link>
      </div>
      {loaded && demoDocument ? children : <div className="demo-wait" aria-busy="true" />}
    </>
  );
}
