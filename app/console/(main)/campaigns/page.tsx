import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B34-campaigns";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
