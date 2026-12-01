import type { Metadata } from "next";

export const metadata: Metadata = { title: { default: "Console", template: "%s | VyapaarMate console" }, robots: { index: false, follow: false } };

export default function ConsoleBareLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
