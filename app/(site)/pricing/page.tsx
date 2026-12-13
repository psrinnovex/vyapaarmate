import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W02-pricing";
import { JsonLd, softwareNode } from "@/screens/site/parts/structured";

export const metadata: Metadata = createMetadata({
  title: "Pricing",
  description: "Start free with 0% commission and no setup fee. Growth ₹199 and Pro ₹499 a month per shop, before GST.",
  path: "/pricing"
});

export default function Page() {
  return (
    <>
      <JsonLd nodes={[softwareNode()]} />
      <Screen />
    </>
  );
}
