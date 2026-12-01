import type { Metadata } from "next";
import Screen, { title } from "@/screens/admin/A01b-two-step";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
