import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W29-pre-register";
import { platformForPage } from "@/server/platform-page";

export const metadata: Metadata = createMetadata({
  title: "Pre-register",
  description: "VyapaarMate is opening soon in Bengaluru and Andhra Pradesh. Shops and customers can pre-register free and hear from us when it opens.",
  path: "/pre-register"
});

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
