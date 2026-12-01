import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B47-qr-kit";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
