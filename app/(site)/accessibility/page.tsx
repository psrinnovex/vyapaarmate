import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W20-accessibility";

export const metadata: Metadata = createMetadata({
  title: "Accessibility",
  description: "We want everyone to be able to order, book and run a shop with VyapaarMate. How it works with screen readers, keyboards and large text.",
  path: "/accessibility"
});

export default function Page() {
  return <Screen />;
}
