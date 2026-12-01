import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B23-menu";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
