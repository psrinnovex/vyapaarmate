import type { Metadata } from "next";
import { ConsoleShell } from "@/features/shell/console-shell";
import { GlobalOrderAlert } from "@/screens/console/parts/global-alert";
import "@/screens/console/live.css";

export const metadata: Metadata = { title: { default: "Console", template: "%s | VyapaarMate console" }, robots: { index: false, follow: false } };

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConsoleShell>
      {children}
      <GlobalOrderAlert />
    </ConsoleShell>
  );
}
