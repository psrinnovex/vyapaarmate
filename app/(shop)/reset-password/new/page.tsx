import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C20b-new-password";

export const metadata: Metadata = { title };

export default async function Page({ searchParams }: { searchParams: Promise<{ email?: string | string[] }> }) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : undefined;
  return <Screen email={email} />;
}
