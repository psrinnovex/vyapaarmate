import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W28-ai";

export const metadata: Metadata = createMetadata({
  title: "How Mitra, our AI, works",
  description: "Mitra explains your shop's own numbers: what to make ready, when it will be busy and which regulars to call back. It never changes anything by itself.",
  path: "/ai"
});

export default function Page() {
  return <Screen />;
}
