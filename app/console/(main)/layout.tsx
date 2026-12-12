import type { Metadata } from "next";
import { ConsoleShell } from "@/features/shell/console-shell";
import { RequireSignIn } from "@/features/sync/account";
import { GlobalOrderAlert, SupportWatch } from "@/screens/console/parts/global-alert";
import { KitchenPrinter, PaymentClaims } from "@/screens/console/parts/pay-claims";
import "@/screens/console/live.css";

export const metadata: Metadata = { title: { default: "Console", template: "%s | VyapaarMate console" }, robots: { index: false, follow: false } };

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireSignIn area="business" signIn="/console/sign-in">
      <ConsoleShell>
        {children}
        <GlobalOrderAlert />
        <SupportWatch />
        <PaymentClaims />
        <KitchenPrinter />
      </ConsoleShell>
    </RequireSignIn>
  );
}
