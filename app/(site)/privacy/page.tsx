import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W14-privacy";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({
  title: "Privacy notice",
  description: "What VyapaarMate keeps about you, why, and how to use your rights under the Digital Personal Data Protection Act, 2023.",
  path: "/privacy"
});

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
