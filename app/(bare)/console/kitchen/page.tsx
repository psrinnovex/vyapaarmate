import type { Metadata } from "next";
import Screen, { title } from "@/screens/bare/B53-kitchen";
import "@/screens/console/live.css";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
