import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B45-whatsapp";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
