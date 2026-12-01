import type { Metadata } from "next";
import Screen, { title } from "@/screens/admin/A03-approvals";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
