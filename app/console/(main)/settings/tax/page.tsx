import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B43-tax";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
