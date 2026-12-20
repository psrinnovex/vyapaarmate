import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { codeRoutes } from "@/server/notify/senders";
import { appUrl, invoicesReady, providerName, shopProviderName } from "@/server/payments/provider";
import type { Grant } from "@/server/sync/visibility";

/**
 * How this deployment is set up, for the team's Settings page: which gateway takes plan payments,
 * whether WhatsApp and email are connected, and when the gateways last reached us. Only whether a
 * key is set, never a key itself.
 */
export async function consoleSettings(grant: Grant) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
  const set = (name: string) => Boolean(process.env[name]?.trim());
  const [hooks] = await query<{ plans: Date | null; shops: Date | null }>(
    `SELECT max(received_at) FILTER (WHERE provider IN ('cashfree', 'sandbox')) AS plans,
            max(received_at) FILTER (WHERE provider LIKE '%:%') AS shops
       FROM vm.webhook WHERE provider <> 'whatsapp'`
  );
  const [gateways] = await query<{ active: number; onboarding: number }>(
    `SELECT count(*) FILTER (WHERE status = 'active')::int AS active, count(*) FILTER (WHERE status = 'onboarding')::int AS onboarding FROM vm.gateway_account`
  );
  const msg = process.env.VM_MSG_DRIVER ?? "log";
  const routes = codeRoutes();
  const at = (d: Date | null | undefined) => (d ? new Date(d).getTime() : null);
  return {
    plans: {
      gateway: providerName(),
      live: providerName() === "cashfree" && process.env.CASHFREE_ENV === "production",
      keys: set("CASHFREE_APP_ID") && set("CASHFREE_SECRET_KEY"),
      // Pasted into Cashfree twice: Payment Gateway webhooks (plans paid once, top-ups) and Subscriptions webhooks (AutoPay).
      webhook: `${appUrl()}/api/v2/webhooks/cashfree`,
      lastWebhook: at(hooks?.plans)
    },
    shops: { gateway: shopProviderName(), active: gateways?.active ?? 0, onboarding: gateways?.onboarding ?? 0, lastWebhook: at(hooks?.shops) },
    whatsapp: msg === "whatsapp" && set("WHATSAPP_PHONE_NUMBER_ID") && set("WHATSAPP_ACCESS_TOKEN"),
    codes: routes,
    email: (process.env.VM_EMAIL_DRIVER ?? "log") === "resend" && set("RESEND_API_KEY") && set("VM_EMAIL_FROM"),
    invoices: invoicesReady(),
    keyRotation: set("VM_SECRETS_KEY_PREVIOUS")
  };
}

export type ConsoleSettings = Awaited<ReturnType<typeof consoleSettings>>;
