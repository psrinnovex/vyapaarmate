import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Home from "@/screens/site/W01-home";
import { questions } from "@/screens/site/parts/questions";
import { faqNode, JsonLd, softwareNode } from "@/screens/site/parts/structured";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = {
  ...createMetadata({
    description: "Your shop's own order link, UPI payments to your bank and WhatsApp updates, live on your phone and counter screen. 0% commission. Start free.",
    path: "/"
  }),
  title: { absolute: "VyapaarMate: orders in, money in, customers back" }
};

/** W01 Home: one responsive page (the desktop board from 900px, the phone board below). */
export default async function Page() {
  await platformForPage();
  return (
    <>
      <JsonLd nodes={[softwareNode(), faqNode("/", questions())]} />
      <Home />
    </>
  );
}
