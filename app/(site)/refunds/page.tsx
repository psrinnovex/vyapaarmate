import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W17-refunds";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({
  title: "Refunds and cancellations",
  description: "Who refunds you, how, and how long it usually takes.",
  path: "/refunds"
});

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
