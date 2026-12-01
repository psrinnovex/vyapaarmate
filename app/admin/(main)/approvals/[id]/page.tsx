import type { Metadata } from "next";
import Screen, { title } from "@/screens/admin/A04-review";

export const metadata: Metadata = { title };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Screen id={decodeURIComponent(id)} />;
}
