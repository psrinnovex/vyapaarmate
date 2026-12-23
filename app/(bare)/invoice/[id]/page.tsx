import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { teamCan } from "@/features/team";
import { createMetadata } from "@/lib/seo";
import { readSession, sessionActive } from "@/server/auth/session";
import { checkInvoiceLink } from "@/server/billing/links";
import { invoice } from "@/server/billing/service";
import { InvoicePage } from "@/screens/pay/invoice";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createMetadata({ title: "Invoice", description: "GST invoice", path: "/invoice", noIndex: true });

/** A printable GST invoice or credit note: for the shop's owner (signed in) or a signed link. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; t?: string }> }) {
  const { id } = await params;
  const { e, t } = await searchParams;
  const found = await invoice(id);
  if (!found) notFound();
  let allowed = checkInvoiceLink(id, e ?? null, t ?? null);
  if (!allowed) {
    const session = await readSession(new Request("http://local/", { headers: await headers() }));
    const account = sessionActive(session) ? session.account : null;
    allowed = Boolean(account && ((account.role === "admin" && teamCan(account.access ?? [], "billing.see")) || (account.role === "owner" && account.shop_id === found.shop_id)));
  }
  if (!allowed) notFound();
  return <InvoicePage invoice={{ ...found, issuedAt: new Date(found.issued_at).getTime() }} />;
}
