import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C08-pay";

export const metadata: Metadata = { title };

export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string | string[] }> }) {
  const sp = await searchParams;
  const order = typeof sp.order === "string" ? sp.order : undefined;
  return <Screen order={order} />;
}
