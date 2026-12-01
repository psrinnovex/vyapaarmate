import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W18-complaints";

export const metadata: Metadata = createMetadata({
  title: "Raise a complaint",
  description: "Raise a complaint about an order, a shop, a payment or your data. You get a ticket number now; we acknowledge within 48 hours.",
  path: "/complaints"
});

export default function Page() {
  return <Screen />;
}
