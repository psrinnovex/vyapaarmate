import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W11-technology";

export const metadata: Metadata = createMetadata({
  title: "How every screen stays in step",
  description: "VyapaarSync in plain words: what happens when a shop owner marks masala dosa sold out, and how every screen stays in step, even offline.",
  path: "/technology"
});

export default function Page() {
  return <Screen />;
}
