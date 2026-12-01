import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W12-partners";

export const metadata: Metadata = createMetadata({
  title: "For partners",
  description: "For banks, incubators, government programmes and associations helping neighbourhood shops go digital.",
  path: "/partners"
});

export default function Page() {
  return <Screen />;
}
