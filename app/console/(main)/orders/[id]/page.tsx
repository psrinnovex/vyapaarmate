import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B17-order";
import "@/screens/console/live.css";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
