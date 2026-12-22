import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W13-about";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({
  title: "About PSHR INNOVEX",
  description: "We build VyapaarMate so a tiffin centre, salon or clinic can take orders and payments online without giving away a cut of every sale.",
  path: "/about"
});

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
