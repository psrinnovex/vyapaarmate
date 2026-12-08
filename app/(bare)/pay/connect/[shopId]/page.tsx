import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createMetadata } from "@/lib/seo";
import { query } from "@/server/db";
import { providerName } from "@/server/payments/provider";
import { TestOnboarding } from "@/screens/pay/checkout";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createMetadata({ title: "Connect payments", description: "Payment account set-up", path: "/pay", noIndex: true });

/** The test gateway's account set-up (Cashfree uses its own onboarding pages instead). */
export default async function Page({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  if (providerName() !== "sandbox") notFound();
  const [session] = await query<{ status: string; detail: { name?: string } }>("SELECT status, detail FROM vm.sandbox_session WHERE id = $1", [`merchant:${shopId}`]);
  if (!session) notFound();
  return <TestOnboarding shopId={shopId} name={session.detail.name ?? "Your shop"} status={session.status} />;
}
