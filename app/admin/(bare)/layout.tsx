import type { Metadata } from "next";
import "@/screens/admin/admin.css";

export const metadata: Metadata = { title: { default: "Team console", template: "%s | VyapaarMate team" }, robots: { index: false, follow: false } };

export default function AdminBareLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
