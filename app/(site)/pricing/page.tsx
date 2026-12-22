import type { Metadata } from "next";
import { MONTHLY_PRICE, rupees } from "@/features/billing/plans";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W02-pricing";
import { JsonLd, softwareNode } from "@/screens/site/parts/structured";
import { platformForPage } from "@/server/platform-page";

export async function generateMetadata(): Promise<Metadata> {
  await platformForPage();
  return createMetadata({
    title: "Pricing",
    description: `Start free with 0% commission and no setup fee. Growth ${rupees(MONTHLY_PRICE.growth)} and Pro ${rupees(MONTHLY_PRICE.pro)} a month per shop, before GST.`,
    path: "/pricing"
  });
}

export default async function Page() {
  await platformForPage();
  return (
    <>
      <JsonLd nodes={[softwareNode()]} />
      <Screen />
    </>
  );
}
