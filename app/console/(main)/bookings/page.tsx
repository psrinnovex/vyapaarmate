import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B20-bookings";
import "@/screens/console/live.css";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
