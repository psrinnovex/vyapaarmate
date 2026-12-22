import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W08-contact";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({
  title: "Contact",
  description: "Talk to the VyapaarMate team: shop owners, partners and press. We reply within one working day.",
  path: "/contact"
});

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
