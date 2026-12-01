import type { Metadata } from "next";
import Screen, { title } from "@/screens/admin/A02-overview";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
