import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W15-terms";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({
  title: "Terms of service",
  description: "The rules for using VyapaarMate as a customer or as a shop.",
  path: "/terms"
});

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
