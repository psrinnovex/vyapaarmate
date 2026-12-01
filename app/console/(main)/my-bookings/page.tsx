import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B54-my-bookings-staff";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
