import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B35-campaign-editor";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}
