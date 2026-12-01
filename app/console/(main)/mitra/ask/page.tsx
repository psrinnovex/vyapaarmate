import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/AI2-ask";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
