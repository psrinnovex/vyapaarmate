import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C02-item";
import { itemByKey, seedCatalog, shopBySlug } from "@/screens/shop/parts/data";

type Params = { params: Promise<{ shop: string; item: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { shop, item } = await params;
  const s = shopBySlug(seedCatalog(), shop);
  const i = s ? itemByKey(seedCatalog(), s.id, item) : null;
  return { title: s && i ? `${i.name} at ${s.name}` : title };
}

export default async function Page({ params }: Params) {
  const { shop, item } = await params;
  return <Screen slug={shop} item={item} />;
}
