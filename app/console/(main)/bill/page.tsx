import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B64-new-bill";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
