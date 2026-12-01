import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/AI4-weekly";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
