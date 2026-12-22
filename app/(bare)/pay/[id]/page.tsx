import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PLAN_NAMES } from "@/features/billing/plans";
import { createMetadata } from "@/lib/seo";
import { billingOrder } from "@/server/billing/service";
import { topupOf } from "@/server/billing/topup";
import { query } from "@/server/db";
import { orderPayment } from "@/server/payments/orders";
import { sandboxView } from "@/server/payments/sandbox";
import { gatewayMode } from "@/server/payments/settings";
import { loadPlatform } from "@/server/platform";
import { CashfreeLaunch, TestCheckout } from "@/screens/pay/checkout";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createMetadata({ title: "Pay", description: "Secure payment", path: "/pay", noIndex: true });

/**
 * The payer's checkout. With Cashfree it opens Cashfree's own page; with the test gateway it shows a
 * test page that behaves the same way (pay, decline, AutoPay) and moves no money.
 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await loadPlatform();
  if (!/^(bo|op|ft)_[a-f0-9]{16}$/.test(id)) notFound();
  let payee = "VyapaarMate";
  let what = "";
  let amount = 0;
  let status = "created";
  let providerName = "sandbox";
  let ref: string | null = null;
  let method: "once" | "autopay" = "once";
  let mode = gatewayMode();
  if (id.startsWith("bo_")) {
    const order = await billingOrder(id);
    if (!order) notFound();
    what = `${PLAN_NAMES[order.plan]} plan, 1 ${order.cycle}`;
    amount = order.total_paise;
    status = order.status;
    providerName = order.provider;
    ref = order.provider_ref;
    method = order.method;
    payee = "PSHR INNOVEX PRIVATE LIMITED (VyapaarMate)";
  } else if (id.startsWith("ft_")) {
    const topup = await topupOf(id);
    if (!topup) notFound();
    what = "Order fees balance, GST included";
    amount = topup.amount_paise;
    status = topup.status;
    providerName = topup.provider;
    ref = topup.provider_ref;
    payee = "PSHR INNOVEX PRIVATE LIMITED (VyapaarMate)";
  } else {
    const p = await orderPayment(id);
    if (!p) notFound();
    const [shop] = await query<{ name: string }>("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = $1", [p.shop_id]);
    const [order] = await query<{ token: number }>("SELECT (data->>'token')::int AS token FROM vm.row WHERE tbl = 'orders' AND id = $1", [p.order_id]);
    // The shop's own Cashfree account decides which environment its checkout opens in.
    const [gateway] = await query<{ mode: "sandbox" | "production" | null }>("SELECT mode FROM vm.gateway_account WHERE shop_id = $1", [p.shop_id]);
    if (gateway?.mode) mode = gateway.mode;
    payee = shop?.name ?? "Shop";
    what = `Order #${order?.token ?? ""}`;
    amount = p.amount_paise;
    status = p.status;
    providerName = p.provider;
    ref = p.provider_ref;
  }
  if (status !== "created") return <TestCheckout id={id} payee={payee} what={what} amount={amount} method={method} closed={status} />;
  if (providerName === "cashfree" && ref) {
    return <CashfreeLaunch sessionId={ref} flow={method === "autopay" ? "mandate" : "payment"} mode={mode} payee={payee} what={what} amount={amount} />;
  }
  const view = await sandboxView(id);
  if (!view) notFound();
  return <TestCheckout id={id} payee={payee} what={what} amount={amount} method={view.kind === "mandate" ? "autopay" : "once"} closed={view.status === "pending" ? null : view.status} recurring={Number(view.detail.recurring ?? 0) || undefined} cycle={String(view.detail.cycle ?? "")} />;
}
