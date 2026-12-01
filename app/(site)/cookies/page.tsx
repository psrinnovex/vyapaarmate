import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W22-cookies";

export const metadata: Metadata = createMetadata({
  title: "Cookie and analytics choices",
  description: "Choose whether VyapaarMate may measure visits to this website. Analytics stay off unless you turn them on.",
  path: "/cookies"
});

export default function Page() {
  return <Screen />;
}
