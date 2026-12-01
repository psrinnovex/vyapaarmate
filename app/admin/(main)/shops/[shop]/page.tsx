import type { Metadata } from "next";
import Screen, { title } from "@/screens/admin/A06-shop";

export const metadata: Metadata = { title };

export default async function Page({ params }: { params: Promise<{ shop: string }> }) {
  const { shop } = await params;
  return <Screen slug={decodeURIComponent(shop)} />;
}
