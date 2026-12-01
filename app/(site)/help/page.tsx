import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W09-help";

export const metadata: Metadata = createMetadata({
  title: "Help centre",
  description: "Answers for customers and shop owners: payments and refunds, orders, bookings, sign-in, running your shop and privacy.",
  path: "/help"
});

export default function Page() {
  return <Screen />;
}
