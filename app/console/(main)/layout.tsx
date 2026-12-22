import type { Metadata } from "next";
import { ConsoleShell } from "@/features/shell/console-shell";
import { NoticeBar } from "@/features/platform-live";
import { RequireSignIn } from "@/features/sync/account";
import { GlobalOrderAlert, SupportWatch } from "@/screens/console/parts/global-alert";
import { KitchenPrinter, PaymentClaims } from "@/screens/console/parts/pay-claims";
import { FeeBanner } from "@/screens/console/parts/fee-balance";
import "@/screens/console/live.css";

export const metadata: Metadata = { title: { default: "Console", template: "%s | VyapaarMate console" }, robots: { index: false, follow: false } };

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireSignIn area="business" signIn="/console/sign-in">
      <NoticeBar app="business" />
      <ConsoleShell>
        {children}
        <GlobalOrderAlert />
        <SupportWatch />
        <PaymentClaims />
        <KitchenPrinter />
        <FeeBanner />
      </ConsoleShell>
    </RequireSignIn>
  );
}
