import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B51-data-privacy";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
