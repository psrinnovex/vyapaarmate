import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C20b-new-password";

export const metadata: Metadata = { title };

export default async function Page({ searchParams }: { searchParams: Promise<{ email?: string | string[]; token?: string | string[] }> }) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : undefined;
  const token = typeof sp.token === "string" ? sp.token : undefined;
  return <Screen email={email} token={token} />;
}
