import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W06-sync-lab";

export const metadata: Metadata = createMetadata({
  title: "Sync lab",
  description: "Three live screens of the demo shop on one log. Switch a screen's internet off, make changes, and switch it back.",
  path: "/sync-lab"
});

export default function Page() {
  return <Screen />;
}
