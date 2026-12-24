import { APP_RELEASE, appRuleProblem, istStart, noticeProblem, priceProblem, type AppName, type AppNotice, type AppRule, type CompanyFacts, type PriceChange } from "@/features/platform";
import { FOUNDING_PRO_MONTHLY, monthlyPrice, nextPrices, rupees } from "@/features/billing/plans";
import { cleanPhone, phonePattern, upiPattern } from "@/features/sync/model";
import { gstinError } from "@/features/tax-ids";
import { guestKey } from "@/features/launch";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { requireFreshCode } from "@/server/auth/flows";
import { tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { kickJobs } from "@/server/jobs/kick";
import { hidden } from "@/server/notify/senders";
import { cashfree } from "@/server/payments/cashfree";
import { GATEWAY_APP_CONTEXT, GATEWAY_SECRET_CONTEXT, type SavedGateway, type SavedPayee } from "@/server/payments/settings";
import type { SavedLaunch } from "@/server/launch-state";
import { loadPlatform, savedParts } from "@/server/platform";
import { seal } from "@/server/secrets";
import type { Grant } from "@/server/sync/visibility";
import { longDate } from "@/server/billing/service";
import { recordAudit } from "./audit";
import { requireTeamAction } from "./roles";

/**
 * What an Admin changes in Settings (vm.platform_setting). Each change is checked here, written with
 * its audit entry in one transaction and in force at once. Changes to our payment keys or payout
 * account also need a fresh authenticator code, and every Admin gets an email about them.
 */

export const bad = (message: string) => new HttpError(400, message);
const line = (value: string | null | undefined, most: number) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, most) || null;

export async function save(grant: Grant, key: string, value: unknown, did: string, more?: (db: PoolClient) => Promise<unknown>) {
  await tx(async (db) => {
    if (value === null) await db.query("DELETE FROM vm.platform_setting WHERE key = $1", [key]);
    else {
      await db.query(
        "INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by",
        [key, JSON.stringify(value), grant.name || "VyapaarMate team"]
      );
    }
    await more?.(db);
    await recordAudit({ grant, kind: "settings", did, on: "VyapaarMate" }, db);
  });
  await loadPlatform({ fresh: true });
}

// ---------------------------------------------------------------- company details

const NAMES: Record<keyof CompanyFacts, string> = {
  cin: "CIN",
  gstin: "GSTIN",
  office: "Registered office",
  email: "Email",
  phone: "Phone",
  supportPhone: "Support phone",
  grievanceName: "Grievance officer",
  grievanceEmail: "Grievance officer's email",
  grievancePhone: "Grievance officer's phone",
  courtsCity: "Courts city"
};
export const COMPANY_KEYS = Object.keys(NAMES) as (keyof CompanyFacts)[];
const emailPattern = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

function companyValue(key: keyof CompanyFacts, raw: string | null | undefined): string | null {
  const value = line(raw, key === "office" ? 300 : 120);
  if (!value) return null;
  if (key === "gstin") {
    const gstin = value.toUpperCase().replace(/\s/g, "");
    const problem = gstinError(gstin);
    if (problem) throw bad(problem);
    return gstin;
  }
  if (key === "cin") {
    const cin = value.toUpperCase().replace(/\s/g, "");
    if (!/^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(cin)) throw bad("A CIN has 21 characters, like U72900KA2020PTC123456. Copy it from the certificate of incorporation");
    return cin;
  }
  if (key === "email" || key === "grievanceEmail") {
    if (!emailPattern.test(value)) throw bad(`${NAMES[key]}: enter an address like name@example.com`);
    return value.toLowerCase();
  }
  if (key === "phone" || key === "grievancePhone") {
    const phone = cleanPhone(value);
    if (!phonePattern.test(phone)) throw bad(`${NAMES[key]}: enter a 10-digit Indian mobile number`);
    return phone;
  }
  // The support line is shown with its hours, "98765 43210, 9 am to 9 pm".
  if (key === "supportPhone" && !/\d{10}/.test(value.replace(/[\s+-]/g, ""))) throw bad("Support phone: include the 10-digit number");
  return value;
}

export async function saveCompany(grant: Grant, input: Partial<Record<keyof CompanyFacts, string | null>>) {
  requireTeamAction(grant, "platform.company");
  const before = (await savedParts()).company ?? {};
  const next: Partial<CompanyFacts> = { ...before };
  const changed: string[] = [];
  for (const key of COMPANY_KEYS) {
    if (!(key in input)) continue;
    const value = companyValue(key, input[key]);
    if ((before[key] ?? null) === value) continue;
    if (value) next[key] = value;
    else delete next[key];
    changed.push(`${NAMES[key]} ${value ? `set to ${value}` : "cleared"}`);
  }
  if (!changed.length) throw bad("Nothing changed");
  await save(grant, "company", next, `Company details: ${changed.join("; ")}`);
}

// ---------------------------------------------------------------- plan prices

/** A plain message to each shop on a paid plan whose list price the change touches (a locked Founding price is not). */
const tellShops = (db: PoolClient, from: number, title: string, body: string) =>
  db.query(
    `INSERT INTO vm.job (kind, shop_id, payload)
     SELECT 'billing.notify', shop_id, jsonb_build_object('shopId', shop_id, 'title', $2::text, 'body', $3::text, 'url', '/console/settings/plan')
       FROM vm.subscription WHERE plan <> 'free' AND NOT (founding AND plan = 'pro' AND price_lock_until IS NOT NULL AND price_lock_until > to_timestamp($1 / 1000.0))`,
    [from, title, body]
  );

export async function planPrices(grant: Grant, input: { growth: number; pro: number; from: number }) {
  requireTeamAction(grant, "platform.prices");
  const now = Date.now();
  const change: PriceChange = { growth: input.growth, pro: input.pro, from: istStart(input.from) };
  await loadPlatform({ fresh: true });
  const current = { growth: monthlyPrice("growth", now), pro: monthlyPrice("pro", now) };
  const problem = priceProblem(current, change, now, FOUNDING_PRO_MONTHLY);
  if (problem) throw bad(problem);
  const past = ((await savedParts()).prices ?? []).filter((p) => p.from <= now && p.from !== change.from);
  const names = `Growth ${rupees(change.growth)} and Pro ${rupees(change.pro)} a month`;
  const starts = change.from > now ? `from ${longDate(change.from)}` : "from today";
  await save(grant, "prices", [...past, change], `Plan prices: ${names}, ${starts}`, (db) =>
    tellShops(db, change.from, `New plan prices ${starts}`, `VyapaarMate will cost ${names} plus GST ${starts} (now ${rupees(current.growth)} and ${rupees(current.pro)}). It applies from your next renewal after that day; time you have paid for doesn't change.`)
  );
  kickJobs();
}

export async function cancelPrices(grant: Grant) {
  requireTeamAction(grant, "platform.prices");
  const now = Date.now();
  await loadPlatform({ fresh: true });
  const planned = nextPrices(now);
  if (!planned) throw bad("No change of prices is planned");
  const past = ((await savedParts()).prices ?? []).filter((p) => p.from <= now);
  await save(grant, "prices", past.length ? past : null, `Plan prices: the change planned for ${longDate(planned.from)} is called off`, (db) =>
    tellShops(db, planned.from, "Plan prices stay as they are", `The change planned for ${longDate(planned.from)} is called off. Growth stays ${rupees(monthlyPrice("growth", now))} and Pro ${rupees(monthlyPrice("pro", now))} a month plus GST.`)
  );
  kickJobs();
}

// ---------------------------------------------------------------- the phone apps

const APP_NAMES: Record<AppName, string> = { customer: "VyapaarMate", business: "VyapaarMate Business" };

export async function saveAppRule(grant: Grant, app: AppName, input: { min: string; link: string | null }) {
  requireTeamAction(grant, "platform.apps");
  const rule: AppRule = { min: input.min.trim(), link: line(input.link, 500) };
  const problem = appRuleProblem(rule);
  if (problem) throw bad(problem);
  const saved = (await savedParts()).apps ?? {};
  await save(grant, "apps", { ...saved, [app]: rule }, `${APP_NAMES[app]} app: oldest version ${rule.min}, update from ${rule.link ?? "Google Play"} (newest ${APP_RELEASE})`);
}

export async function saveNotice(grant: Grant, input: Pick<AppNotice, "text" | "to" | "until"> | null) {
  requireTeamAction(grant, "platform.notice");
  if (!input) return save(grant, "notice", null, "Notice taken down");
  const notice: AppNotice = { id: `n_${randomUUID().slice(0, 8)}`, text: line(input.text, 400) ?? "", to: input.to, until: input.until };
  const problem = noticeProblem(notice, Date.now());
  if (problem) throw bad(problem);
  const to = { both: "customers and businesses", customer: "customers", business: "businesses" }[notice.to];
  await save(grant, "notice", notice, `Notice for ${to} until ${longDate(notice.until)}: ${notice.text}`);
}

// ---------------------------------------------------------------- launch

const GUESTS_MOST = 500;

/** Changes a setting from what is saved now, one change at a time, so two Admins don't undo each other. */
export async function changeSaved<T>(grant: Grant, key: string, start: T, change: (now: T, db: PoolClient) => Promise<{ next: T; did: string }> | { next: T; did: string }) {
  requireTeamAction(grant, "platform.launch");
  await tx(async (db) => {
    const { rows } = await db.query<{ value: T }>("SELECT value FROM vm.platform_setting WHERE key = $1 FOR UPDATE", [key]);
    const { next, did } = await change(rows[0]?.value ?? start, db);
    await db.query(
      "INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by",
      [key, JSON.stringify(next), grant.name || "VyapaarMate team"]
    );
    await recordAudit({ grant, kind: "settings", did, on: "VyapaarMate" }, db);
  });
  await loadPlatform({ fresh: true });
}

const changeLaunch = (grant: Grant, change: (now: SavedLaunch) => { next: SavedLaunch; did: string }) => changeSaved<SavedLaunch>(grant, "launch", { open: true, day: null, guests: [] }, change);

/** Opens VyapaarMate to everyone, or closes it to all but the team and its guests. */
export const openLaunch = (grant: Grant, open: boolean) =>
  changeLaunch(grant, (now) => ({ next: { ...now, open }, did: open ? "VyapaarMate opened to everyone" : "VyapaarMate closed to the public" }));

/** The day it opens, shown to visitors; null: no day is told. It does not open by itself. */
export async function planLaunch(grant: Grant, day: number | null) {
  if (day !== null && (!Number.isFinite(day) || day <= Date.now())) throw bad("Choose a day still to come");
  if (day !== null && day > Date.now() + 366 * 86_400_000) throw bad("Choose a day within a year");
  await changeLaunch(grant, (now) => ({ next: { ...now, day: day === null ? null : istStart(day) }, did: day === null ? "Launch day removed" : `Launch day set to ${longDate(day)}` }));
}

/** Lets someone use everything before launch, by the number or email they sign in with. */
export async function inviteGuest(grant: Grant, input: { who: string; name: string }) {
  const who = guestKey(input.who);
  if (!who) throw bad("Enter a 10-digit mobile number or an email address");
  const name = line(input.name, 80) ?? "";
  await changeLaunch(grant, (now) => {
    if (now.guests.length >= GUESTS_MOST && !now.guests.some((guest) => guest.who === who)) throw bad(`At most ${GUESTS_MOST} people can be let in before launch`);
    return { next: { ...now, guests: [...now.guests.filter((guest) => guest.who !== who), { who, name }] }, did: `Let in before launch: ${name || "someone"} (${hidden(who)})` };
  });
}

export const removeGuest = (grant: Grant, who: string) =>
  changeLaunch(grant, (now) => {
    const guest = now.guests.find((one) => one.who === who);
    if (!guest) throw new HttpError(404, "They are no longer on the list");
    return { next: { ...now, guests: now.guests.filter((one) => one !== guest) }, did: `No longer let in before launch: ${guest.name || "someone"} (${hidden(who)})` };
  });

// ---------------------------------------------------------------- our payment keys and payout account

/** One email per Admin (never the key itself), in the same transaction as the change. */
export const tellAdmins = (db: PoolClient, title: string, body: string) =>
  db.query(
    `INSERT INTO vm.job (kind, payload)
     SELECT 'admin.alert', jsonb_build_object('accountId', id, 'title', $1::text, 'body', $2::text)
       FROM vm.account WHERE role = 'admin' AND disabled_at IS NULL AND password_hash IS NOT NULL AND email IS NOT NULL AND (job IS NULL OR job = 'Admin')`,
    [title, body]
  );

export const who = (grant: Grant) => grant.name || "Someone on the team";

export async function saveGateway(grant: Grant, input: { appId: string; secret: string; code: string }) {
  requireTeamAction(grant, "platform.payments");
  const appId = input.appId.trim();
  const secret = input.secret.trim();
  if (!/^[\w-]{8,120}$/.test(appId)) throw bad("Copy the App ID from Cashfree, Developers, API keys");
  if (!/^[\w-]{16,200}$/.test(secret)) throw bad("Copy the secret key from Cashfree, Developers, API keys");
  await requireFreshCode(grant.accountId, input.code);
  // Cashfree itself says whether the pair works, and whether it is for test or live payments.
  let mode: SavedGateway["mode"] | null;
  try {
    mode = await cashfree.checkKeys({ appId, secret });
  } catch {
    throw new HttpError(503, "Cashfree didn't answer, so the keys weren't checked or saved. Try again in a minute");
  }
  if (!mode) throw bad("Cashfree doesn't accept these keys. Copy both again; the App ID and the secret key are a pair");
  // Test payments move no money but would still start plans.
  if (mode === "sandbox" && process.env.NODE_ENV === "production" && process.env.VM_ALLOW_TEST_PAYMENTS !== "true") throw bad("These are Cashfree's test keys, which take no real money. Paste the live keys");
  const gateway: SavedGateway = { appId: seal(appId, GATEWAY_APP_CONTEXT), secret: seal(secret, GATEWAY_SECRET_CONTEXT), end: appId.slice(-4), mode };
  const kind = mode === "production" ? "live" : "test";
  await save(grant, "gateway", gateway, `Cashfree ${kind} keys saved, App ID ending ${gateway.end}`, (db) => tellAdmins(db, "VyapaarMate's Cashfree keys were changed", `${who(grant)} saved ${kind} keys for the Cashfree account with the App ID ending ${gateway.end}. Plan payments and top-ups now go there.`));
  kickJobs();
  return { mode };
}

export async function removeGateway(grant: Grant, code: string) {
  requireTeamAction(grant, "platform.payments");
  if (!(await savedParts()).gateway) throw bad("No Cashfree keys are saved here");
  await requireFreshCode(grant.accountId, code);
  await save(grant, "gateway", null, "Cashfree keys removed", (db) => tellAdmins(db, "VyapaarMate's Cashfree keys were removed", `${who(grant)} removed the Cashfree keys saved in Settings. Online payments and AutoPay charges stop until keys are added again.`));
  kickJobs();
}

export async function savePayee(grant: Grant, input: { name: string | null; upi: string | null; bankAccount: string | null; ifsc: string | null; bankName: string | null; phone: string | null; code: string }) {
  requireTeamAction(grant, "platform.payments");
  const payee: SavedPayee = {
    name: line(input.name, 120),
    upi: line(input.upi, 100),
    bankAccount: (input.bankAccount ?? "").replace(/\s/g, "") || null,
    ifsc: (input.ifsc ?? "").trim().toUpperCase() || null,
    bankName: line(input.bankName, 80),
    phone: input.phone?.trim() ? cleanPhone(input.phone) : null
  };
  if (payee.upi && !upiPattern.test(payee.upi)) throw bad("Enter a UPI ID like name@bank");
  if (payee.bankAccount && !/^\d{9,18}$/.test(payee.bankAccount)) throw bad("A bank account number has 9 to 18 digits");
  if (payee.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(payee.ifsc)) throw bad("An IFSC has 11 characters, like HDFC0001234");
  if (Boolean(payee.bankAccount) !== Boolean(payee.ifsc)) throw bad("Add both the account number and the IFSC, or neither");
  if (payee.phone && !phonePattern.test(payee.phone)) throw bad("Phone: enter a 10-digit Indian mobile number");
  await requireFreshCode(grant.accountId, input.code);
  const where = [payee.upi && `UPI ID ${payee.upi}`, payee.bankAccount && `bank account ending ${payee.bankAccount.slice(-4)}, ${payee.ifsc}`].filter(Boolean).join(" and ") || "no UPI ID or bank account";
  await save(grant, "payee", payee, `Where shops pay us directly: ${where}`, (db) => tellAdmins(db, "Where shops pay VyapaarMate was changed", `${who(grant)} set it to ${where}. Shops see it on Plan and billing now.`));
  kickJobs();
}
