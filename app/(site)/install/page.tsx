import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W07-install";

export const metadata: Metadata = createMetadata({
  title: "Get the apps",
  description: "VyapaarMate for customers and VyapaarMate Business for shops, or add a shop page to your home screen.",
  path: "/install"
});

export default function Page() {
  return <Screen />;
}
