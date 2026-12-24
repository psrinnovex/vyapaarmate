import { PLATFORM_DEFAULTS, setPlatform, platformFacts, type AppNotice, type AppRule, type CompanyFacts, type PlatformFacts, type PriceChange } from "@/features/platform";
import type { Served } from "@/features/cities";
import { soonFestivals, type Festival } from "@/features/festivals";
import { SWITCHES_ID, type Switches } from "@/features/sync/model";
import { databaseUrl, query } from "@/server/db";
import { applyLaunch, type SavedLaunch } from "@/server/launch-state";
import type { WhatsAppStatus } from "@/features/whatsapp-setup";
import { applyWhatsApp, type SavedWhatsApp } from "@/server/notify/whatsapp-settings";
import { applyPayments, type SavedGateway, type SavedPayee } from "@/server/payments/settings";

/**
 * Loads what the team set for the platform (vm.platform_setting, plus the pause switches) so every
 * reader of features/company, features/billing/plans, server/payments and server/notify sees it. Awaited before each
 * v2 API request (server/http.ts) and when a page is made (app/layout.tsx). Kept for a few seconds per
 * server instance; when the database can't be read, the last values stay.
 */

export interface SavedParts {
  company?: Partial<CompanyFacts>;
  prices?: PriceChange[];
  apps?: Partial<PlatformFacts["apps"]>;
  notice?: AppNotice;
  gateway?: SavedGateway;
  payee?: SavedPayee;
  launch?: SavedLaunch;
  cities?: Served;
  whatsapp?: SavedWhatsApp;
  "whatsapp-status"?: WhatsAppStatus;
  icons?: PlatformFacts["icons"];
  festivals?: Festival[];
  switches?: Partial<Switches>;
}

const FRESH_MS = 10_000;
/** A page or an answer never waits longer than this for the settings. */
const WAIT_MS = 1_500;

const shared = globalThis as { __vmPlatformLoad?: { at: number; failed: boolean; known: boolean; loading: Promise<void> | null } };
/** `known`: read at least once since this server started, so what is in memory is the team's and not the defaults. */
const load = (shared.__vmPlatformLoad ??= { at: 0, failed: false, known: false, loading: null });

export async function savedParts(): Promise<SavedParts> {
  const rows = await query<{ key: string; value: unknown }>("SELECT key, value FROM vm.platform_setting UNION ALL SELECT 'switches', data FROM vm.row WHERE tbl = 'settings' AND id = $1", [SWITCHES_ID]);
  return Object.fromEntries(rows.map((row) => [row.key, row.value])) as SavedParts;
}

/** An older app doesn't say which app it is: VM_MIN_APP_VERSION still sets the oldest version for both. */
function rule(saved: AppRule | undefined): AppRule {
  return { min: saved?.min ?? (process.env.VM_MIN_APP_VERSION?.trim() || PLATFORM_DEFAULTS.apps.customer.min), link: saved?.link ?? null };
}

function apply(parts: SavedParts) {
  setPlatform({
    company: parts.company ?? {},
    prices: parts.prices ?? [],
    apps: { customer: rule(parts.apps?.customer), business: rule(parts.apps?.business) },
    notice: parts.notice ?? null,
    paused: { orders: parts.switches?.orders === false, signups: parts.switches?.signups === false },
    launch: { open: parts.launch?.open ?? true, day: parts.launch?.day ?? null },
    served: parts.cities,
    icons: parts.icons,
    festivals: soonFestivals(parts.festivals ?? [], Date.now())
  });
  applyLaunch(parts.launch ?? null);
  applyPayments(parts.gateway ?? null, parts.payee ?? null);
  applyWhatsApp(parts.whatsapp ?? null, parts["whatsapp-status"] ?? null);
}

export async function loadPlatform({ fresh = false }: { fresh?: boolean } = {}): Promise<PlatformFacts> {
  if (!databaseUrl()) return platformFacts();
  const age = Date.now() - load.at;
  if (age < FRESH_MS && (!fresh || load.failed)) return platformFacts();
  load.loading ??= savedParts()
    .then((parts) => {
      apply(parts);
      load.known = true;
      load.failed = false;
    })
    .catch((error: Error) => {
      load.failed = true;
      console.error(`[platform] settings not read, the last ones stay: ${error.message}`);
    })
    .finally(() => {
      load.at = Date.now();
      load.loading = null;
    });
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([load.loading, new Promise<void>((done) => (timer = setTimeout(done, WAIT_MS)))]);
  clearTimeout(timer);
  return platformFacts();
}

/** Waits until the settings were read at least once, for work that must not go by the defaults; false when they can't be. */
export async function platformKnown() {
  await loadPlatform();
  if (!load.known) await load.loading;
  return load.known;
}

/**
 * Whether VyapaarMate is open to everyone (features/launch.ts). A server that has just started waits
 * for the answer, and one that can't read it stays closed: a slow database must not open the doors.
 */
export async function launchOpen() {
  if (!databaseUrl()) return true;
  return (await platformKnown()) && platformFacts().launch.open;
}
