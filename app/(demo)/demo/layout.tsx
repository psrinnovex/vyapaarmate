import type { Metadata } from "next";
import { DemoGate } from "./demo-gate";

export const metadata: Metadata = { title: { default: "Demo", template: "%s | VyapaarMate demo" }, robots: { index: false, follow: false } };

/**
 * Every page under /demo: the real console and shop screens on sample data in this browser
 * (features/sync/demo-scope.ts). The copies beside this file come from scripts/demo-routes.mjs.
 */
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <DemoGate>{children}</DemoGate>;
}
