import type { Metadata } from "next";
import Screen, { title } from "@/screens/admin/A07-orders";

export const metadata: Metadata = { title };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  return <Screen q={typeof q === "string" ? q : ""} />;
}
