import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/bare/W27-maintenance";

export const metadata: Metadata = createMetadata({
  title: "Back soon",
  description: "VyapaarMate is being upgraded before shops open. Shop apps keep working offline.",
  path: "/maintenance",
  noIndex: true
});

export default function Page() {
  return <Screen />;
}
