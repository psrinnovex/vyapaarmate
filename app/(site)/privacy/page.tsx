import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W14-privacy";

export const metadata: Metadata = createMetadata({
  title: "Privacy notice",
  description: "What VyapaarMate keeps about you, why, and how to use your rights under the Digital Personal Data Protection Act, 2023.",
  path: "/privacy"
});

export default function Page() {
  return <Screen />;
}
