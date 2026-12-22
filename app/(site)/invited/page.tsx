import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W30-invited";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({ title: "Sign in before we open", description: "For people the VyapaarMate team invited to use VyapaarMate before it opens.", path: "/invited", noIndex: true });

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
