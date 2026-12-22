import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W18-complaints";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({
  title: "Raise a complaint",
  description: "Raise a complaint about an order, a shop, a payment or your data. You get a ticket number now; we reply within 24 hours and resolve within 15 days at most.",
  path: "/complaints"
});

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
