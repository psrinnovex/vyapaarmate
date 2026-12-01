import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C03-service-salon";
import { seedCatalog, shopBySlug } from "@/screens/shop/parts/data";

type Params = { params: Promise<{ shop: string; service: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { shop } = await params;
  const s = shopBySlug(seedCatalog(), shop);
  return { title: s ? `${s.name}: ${title}` : title };
}

/** Opens the shop's services with this one already picked. */
export default async function Page({ params }: Params) {
  const { shop, service } = await params;
  return <Screen slug={shop} service={service} />;
}
