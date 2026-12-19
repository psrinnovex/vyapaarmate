import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W19-delete-account";

export const metadata: Metadata = createMetadata({
  title: "Delete your account",
  description: "Delete your VyapaarMate account as a customer or shop owner, without installing the app, deleted at once after a code",
  path: "/delete-account"
});

export default function Page() {
  return <Screen />;
}
