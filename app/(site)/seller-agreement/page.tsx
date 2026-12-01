import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W16-seller-agreement";

export const metadata: Metadata = createMetadata({
  title: "Seller agreement",
  description: "The agreement between your shop and PSHR INNOVEX, including the data processing terms.",
  path: "/seller-agreement"
});

export default function Page() {
  return <Screen />;
}
