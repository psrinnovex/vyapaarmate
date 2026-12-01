import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W15-terms";

export const metadata: Metadata = createMetadata({
  title: "Terms of service",
  description: "The rules for using VyapaarMate as a customer or as a shop.",
  path: "/terms"
});

export default function Page() {
  return <Screen />;
}
