import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B14-counter-desktop";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
