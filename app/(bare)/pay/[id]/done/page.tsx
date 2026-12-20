import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createMetadata } from "@/lib/seo";
import { safeReturn } from "@/server/billing/service";
import { PayResult } from "@/screens/pay/result";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createMetadata({ title: "Payment", description: "Payment result", path: "/pay", noIndex: true });

/** Where the gateway sends the payer back. The result comes from the server, never from the link. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ to?: string }> }) {
  const { id } = await params;
  if (!/^(bo|op|ft)_[a-f0-9]{16}$/.test(id)) notFound();
  const { to } = await searchParams;
  return <PayResult id={id} to={safeReturn(to, id.startsWith("op_") ? "/" : id.startsWith("ft_") ? "/console/money#balance" : "/console/settings/plan")} />;
}
