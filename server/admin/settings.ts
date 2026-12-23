import { APP_RELEASE } from "@/features/platform";
import { MONTHLY_PRICE, nextPrices } from "@/features/billing/plans";
import { COMPANY } from "@/features/company";
import { teamCan } from "@/features/team";
import { query } from "@/server/db";
import { codeRoutes } from "@/server/notify/senders";
import { appUrl, invoicesReady, providerName, shopProviderName } from "@/server/payments/provider";
import { gatewayKeys, gatewayMode, payeeSettings } from "@/server/payments/settings";
import { loadPlatform, savedParts } from "@/server/platform";
import { accessIn, type Grant } from "@/server/sync/visibility";
import { COMPANY_KEYS } from "./platform";
import { requireTeamSees } from "./roles";

/**
 * How this deployment is set up, for the team's Settings page: which gateway takes plan payments,
 * whether WhatsApp and email are connected, when the gateways last reached us, and what an Admin
 * can change (server/admin/platform.ts). Only whether a key is set, never a key itself.
 */
export async function consoleSettings(grant: Grant) {
  requireTeamSees(grant, "settings.see");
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
  const facts = await loadPlatform({ fresh: true });
  const { gateway, launch } = await savedParts();
  const changes = await query<{ key: string; updated_at: Date; updated_by: string }>("SELECT key, updated_at, updated_by FROM vm.platform_setting");
  return {
    plans: {
      gateway: providerName(),
      live: providerName() === "cashfree" && gatewayMode() === "production",
      keys: gatewayKeys() !== null,
      // Pasted into Cashfree twice: Payment Gateway webhooks (plans paid once, top-ups) and Subscriptions webhooks (AutoPay).
      webhook: `${appUrl()}/api/v2/webhooks/cashfree`,
      lastWebhook: at(hooks?.plans)
    },
    shops: { gateway: shopProviderName(), active: gateways?.active ?? 0, onboarding: gateways?.onboarding ?? 0, lastWebhook: at(hooks?.shops) },
    whatsapp: msg === "whatsapp" && set("WHATSAPP_PHONE_NUMBER_ID") && set("WHATSAPP_ACCESS_TOKEN"),
    codes: routes,
    email: (process.env.VM_EMAIL_DRIVER ?? "log") === "resend" && set("RESEND_API_KEY") && set("VM_EMAIL_FROM"),
    invoices: invoicesReady(),
    keyRotation: set("VM_SECRETS_KEY_PREVIOUS"),
    edit: {
      company: Object.fromEntries(COMPANY_KEYS.map((key) => [key, COMPANY[key]])) as Record<(typeof COMPANY_KEYS)[number], string | null>,
      prices: { growth: MONTHLY_PRICE.growth, pro: MONTHLY_PRICE.pro, next: nextPrices() },
      apps: facts.apps,
      release: APP_RELEASE,
      notice: facts.notice && facts.notice.until > Date.now() ? facts.notice : null,
      gateway: gateway ? { end: gateway.end, mode: gateway.mode } : null,
      payee: payeeSettings(),
      /** The guest list holds people's numbers: only the server and those who let people in read it (server/launch-state.ts). */
      launch: { ...facts.launch, guests: teamCan(accessIn(grant), "platform.launch") ? (launch?.guests ?? []) : [] },
      /** Who changed each part last, and when. */
      changed: Object.fromEntries(changes.map((c) => [c.key, { at: c.updated_at.getTime(), by: c.updated_by }])) as Record<string, { at: number; by: string } | undefined>
    }
  };
}

export type ConsoleSettings = Awaited<ReturnType<typeof consoleSettings>>;
