import type { Metadata } from "next";
import Screen, { title } from "@/screens/admin/A01-sign-in";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
