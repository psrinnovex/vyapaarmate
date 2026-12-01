import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W05-demo";

export const metadata: Metadata = createMetadata({
  title: "Live demo",
  description: "Try VyapaarMate with a sample tiffin centre as the owner, a customer or our team. Sample data only; nothing is charged or sent.",
  path: "/demo"
});

export default function Page() {
  return <Screen />;
}
