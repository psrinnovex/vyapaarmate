import type { Metadata } from "next";
import { seedCatalog, shopBySlug } from "@/screens/shop/parts/data";
import Screen, { title } from "@/screens/shop/W23-report-listing";

const TITLE = title;

type Params = { params: Promise<{ shop: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { shop } = await params;
  const s = shopBySlug(seedCatalog(), shop);
  return { title: s ? `${s.name}, ${s.area}: ${TITLE}` : TITLE, description: s ? `${s.tagline}. ${s.area}, ${s.city}.` : undefined };
}

/** Shops resolve against the live demo data; an unknown shop shows the not-found page once it loads. */
export default async function Page({ params, searchParams }: Params & { searchParams: Promise<{ item?: string | string[] }> }) {
  const { shop } = await params;
  const { item } = await searchParams;
  return <Screen slug={shop} item={typeof item === "string" ? item : undefined} />;
}
