import type { Metadata } from "next";
import Shop, { title } from "@/screens/shop/C01-shop";
import Salon from "@/screens/shop/C03-service-salon";
import Clinic from "@/screens/shop/C03-service-clinic";
import { seedCatalog, shopBySlug } from "@/screens/shop/parts/data";
import { ByKind } from "@/screens/shop/parts/by-kind";

type Params = { params: Promise<{ shop: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { shop } = await params;
  const s = shopBySlug(seedCatalog(), shop);
  return s ? { title: `${s.name}, ${s.area}`, description: `${s.tagline}. ${s.area}, ${s.city}. Order or book on VyapaarMate.` } : { title };
}

/** A shop's page: the menu for food and kirana, the service list for salons and clinics. */
export default async function Page({ params }: Params) {
  const { shop } = await params;
  const kind = shopBySlug(seedCatalog(), shop)?.kind;
  if (kind === "salon") return <Salon slug={shop} />;
  if (kind === "clinic") return <Clinic slug={shop} />;
  if (kind) return <Shop slug={shop} />;
  return <ByKind slug={shop} food={<Shop slug={shop} />} salon={<Salon slug={shop} />} clinic={<Clinic slug={shop} />} />;
}
