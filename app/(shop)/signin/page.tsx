import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C18-sign-in";

export const metadata: Metadata = { title };

export default async function Page({ searchParams }: { searchParams: Promise<{ add?: string | string[] }> }) {
  const { add } = await searchParams;
  return <Screen adding={add === "phone"} />;
}
