import type { Metadata } from "next";
import { AdminShell } from "@/features/shell/console-shell";
import { RequireSignIn } from "@/features/sync/account";
import { SyncProvider } from "@/features/sync/react";
import "@/screens/admin/admin.css";

export const metadata: Metadata = { title: { default: "Team console", template: "%s | VyapaarMate team" }, robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireSignIn area="admin" signIn="/admin/sign-in">
      <AdminShell>
        <SyncProvider device="admin">{children}</SyncProvider>
      </AdminShell>
    </RequireSignIn>
  );
}
