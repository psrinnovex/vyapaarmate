import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B50-plan";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
