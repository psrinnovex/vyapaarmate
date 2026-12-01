import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B44-bank";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
