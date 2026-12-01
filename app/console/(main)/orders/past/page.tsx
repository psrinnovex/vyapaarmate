import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B19-past-orders";
import "@/screens/console/live.css";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
