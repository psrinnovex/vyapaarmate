import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B32-offers";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
