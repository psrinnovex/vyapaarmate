import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C09-waiting-payment";

export const metadata: Metadata = { title };

export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string | string[]; via?: string | string[] }> }) {
  const sp = await searchParams;
  const order = typeof sp.order === "string" ? sp.order : undefined;
  const via = typeof sp.via === "string" ? sp.via : undefined;
  return <Screen order={order} via={via} />;
}
