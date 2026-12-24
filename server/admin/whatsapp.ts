import { failWords, type WhatsAppStatus } from "@/features/whatsapp-setup";
import { cleanPhone, phonePattern } from "@/features/sync/model";
import { requireFreshCode } from "@/server/auth/flows";
import { newToken, sixDigits } from "@/server/auth/tokens";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import { kickJobs } from "@/server/jobs/kick";
import { WhatsAppRefused } from "@/server/notify/graph";
import { sendWhatsAppTemplate } from "@/server/notify/senders";
import { openWhatsApp, WA_SEALED, whatsAppSender, whatsAppTemplate, type SavedWhatsApp } from "@/server/notify/whatsapp-settings";
import { checkKeys, disconnect, news, setUp, unsettled } from "@/server/notify/whatsapp-setup";
import { loadPlatform, savedParts } from "@/server/platform";
import { seal } from "@/server/secrets";
import type { Grant } from "@/server/sync/visibility";
import { bad, save, tellAdmins, who } from "./platform";
import { requireTeamAction } from "./roles";

/**
 * The WhatsApp card in Settings: an Admin pastes the keys Meta gave them once, and the rest is done
 * from here (server/notify/whatsapp-setup.ts). How things stand is kept in 'whatsapp-status', read
 * again whenever Meta says something changed, every half hour while Meta is deciding, and daily.
 */

const HALF_HOUR = 1800;

async function connection() {
  const { whatsapp } = await savedParts();
  if (!whatsapp) throw bad("WhatsApp is not connected yet");
  return whatsapp;
}

/** Asks Meta how everything stands and keeps the answer; with `fix`, does what is missing first. */
async function refresh(fix: boolean) {
  const { whatsapp: saved, "whatsapp-status": before = null } = await savedParts();
  if (!saved) return;
  let keys: SavedWhatsApp;
  try {
    keys = openWhatsApp(saved);
  } catch {
    throw bad("The saved keys can't be opened any more. Change the keys and paste them again");
  }
  const keep = async (part: { phoneId: string; pin?: string | null }) => {
    const pin = part.pin === undefined ? {} : { pin: part.pin && seal(part.pin, WA_SEALED.pin) };
    await query("UPDATE vm.platform_setting SET value = value || $1::jsonb WHERE key = 'whatsapp' AND value->>'wabaId' = $2", [JSON.stringify({ phoneId: part.phoneId, ...pin }), saved.wabaId]);
  };
  const status = await setUp(keys, { before, fix, keep, newPin: sixDigits, now: Date.now() });
  await tx(async (db) => {
    // Removed, or other keys saved while Meta was answering: this answer is about the old ones.
    const { rows: now } = await db.query<{ value: SavedWhatsApp }>("SELECT value FROM vm.platform_setting WHERE key = 'whatsapp' FOR UPDATE");
    if (now[0]?.value.wabaId !== saved.wabaId || now[0].value.appId !== saved.appId) return;
    const { rows } = await db.query<{ value: WhatsAppStatus }>("SELECT value FROM vm.platform_setting WHERE key = 'whatsapp-status' FOR UPDATE");
    const kept = rows[0]?.value ?? null;
    if (kept && kept.checkedAt > status.checkedAt) return;
    await db.query("INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ('whatsapp-status', $1, 'Meta') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [
      JSON.stringify({ ...status, test: kept?.test })
    ]);
    // An Admin who is connecting sees it on the screen; what changes by itself is told by email.
    const lines = fix ? [] : news(kept, status);
    if (lines.length) await tellAdmins(db, "News about VyapaarMate's WhatsApp", lines.join(" "));
  });
  await loadPlatform({ fresh: true });
  if (unsettled(status)) await enqueue("whatsapp.check", {}, { dedupe: `whatsapp.check:${Math.floor(Date.now() / 1000 / HALF_HOUR) + 1}`, delaySeconds: HALF_HOUR });
  kickJobs();
}

/** Job: how things stand now. It only looks, and sends a sign-in code template Meta refused again once the limit rises; anything else at Meta is changed by a person. */
export async function checkJob() {
  await refresh(false);
}

const digits = (value: string, message: string) => {
  const id = value.replace(/\s/g, "");
  if (!/^\d{5,25}$/.test(id)) throw bad(message);
  return id;
};

export async function connectWhatsApp(grant: Grant, input: { appId: string; wabaId: string; secret: string; token: string; code: string }) {
  requireTeamAction(grant, "platform.whatsapp");
  const keys = {
    appId: digits(input.appId, "The App ID is a number. Copy it from the top of the app's page at developers.facebook.com"),
    wabaId: digits(input.wabaId, "The WhatsApp Business Account ID is a number. Copy it from Business settings, WhatsApp accounts"),
    secret: input.secret.replace(/\s/g, ""),
    token: input.token.replace(/\s/g, "")
  };
  if (!/^[\w-]{16,100}$/.test(keys.secret)) throw bad("Copy the App secret from the app's Settings, Basic");
  if (!/^[\w.-]{40,1000}$/.test(keys.token)) throw bad("Copy the whole access token, as Business settings showed it for the system user");
  await requireFreshCode(grant.accountId, input.code);
  await checkKeys(keys);
  const { whatsapp: old } = await savedParts();
  // New keys for the same account keep its number, PIN and webhook token.
  const same = old?.wabaId === keys.wabaId && old.appId === keys.appId ? old : null;
  const saved: SavedWhatsApp = {
    appId: keys.appId,
    wabaId: keys.wabaId,
    phoneId: same?.phoneId ?? null,
    secret: seal(keys.secret, WA_SEALED.secret),
    token: seal(keys.token, WA_SEALED.token),
    verify: same?.verify ?? seal(newToken(24), WA_SEALED.verify),
    pin: same?.pin ?? null,
    codes: old?.codes ?? true
  };
  const end = `ending ${keys.wabaId.slice(-4)}`;
  await save(grant, "whatsapp", saved, `WhatsApp ${same ? "keys changed" : "connected"}, account ID ${end}`, async (db) => {
    if (!same) await db.query("DELETE FROM vm.platform_setting WHERE key = 'whatsapp-status'");
    await tellAdmins(db, `VyapaarMate's WhatsApp ${same ? "keys were changed" : "was connected"}`, `${who(grant)} saved the keys for the WhatsApp Business Account with the ID ${end}. Messages to customers and shops go from its number.`);
  });
  // The keys are good and saved. If Meta is slow on the rest, the card says so and the next check carries on.
  await refresh(true).catch((error: Error) => console.error(`[whatsapp] set-up stopped: ${error.message}`));
  kickJobs();
}

/** Does what is still missing at Meta and reads how things stand. */
export async function checkWhatsApp(grant: Grant) {
  requireTeamAction(grant, "platform.whatsapp");
  await connection();
  await meta(refresh(true));
}

/** Meta being down is not a fault of ours: say so. */
async function meta(work: Promise<void>) {
  try {
    await work;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error(`[whatsapp] ${(error as Error).message}`);
    throw new HttpError(503, "Meta didn't answer. Try again in a minute");
  }
}

/** The number messages go from, when the account has more than one. */
export async function chooseNumber(grant: Grant, phoneId: string) {
  requireTeamAction(grant, "platform.whatsapp");
  const saved = await connection();
  const chosen = (await savedParts())["whatsapp-status"]?.numbers.find((one) => one.id === phoneId);
  if (!chosen) throw bad("That number is not in the account any more");
  if (saved.phoneId !== phoneId) await save(grant, "whatsapp", { ...saved, phoneId, pin: null }, `WhatsApp messages go from ${chosen.number}`);
  await meta(refresh(true));
}

/** The two-step PIN of a number that already had one. */
export async function numberPin(grant: Grant, pin: string) {
  requireTeamAction(grant, "platform.whatsapp");
  const saved = await connection();
  if (!/^\d{6}$/.test(pin.trim())) throw bad("The PIN has 6 digits");
  await save(grant, "whatsapp", { ...saved, pin: seal(pin.trim(), WA_SEALED.pin) }, "WhatsApp number's two-step PIN entered");
  await meta(refresh(true));
}

/** Whether sign-in codes go on WhatsApp too; email codes always do. */
export async function codesOnWhatsApp(grant: Grant, on: boolean) {
  requireTeamAction(grant, "platform.whatsapp");
  const saved = await connection();
  await save(grant, "whatsapp", { ...saved, codes: on }, on ? "Sign-in codes go on WhatsApp too" : "Sign-in codes go by email only");
}

/** One order update to a number of the Admin's, to see it arrive. */
export async function testWhatsApp(grant: Grant, to: string) {
  requireTeamAction(grant, "platform.whatsapp");
  await connection();
  const phone = cleanPhone(to);
  if (!phonePattern.test(phone)) throw bad("Enter a 10-digit Indian mobile number");
  if (!whatsAppSender()) throw bad("The number can't send yet");
  if (!whatsAppTemplate("update")) throw bad("Meta hasn't approved the order updates template yet");
  let id: string | null;
  try {
    ({ id } = await sendWhatsAppTemplate(phone, "update", "VyapaarMate", "This is a test from the team. WhatsApp updates are working."));
  } catch (error) {
    if (error instanceof WhatsAppRefused) throw bad(failWords(error.code));
    throw new HttpError(503, "WhatsApp didn't take the message. Try again in a minute");
  }
  if (!id) throw new HttpError(503, "WhatsApp didn't take the message. Try again in a minute");
  await query("UPDATE vm.platform_setting SET value = jsonb_set(value, '{test}', $1::jsonb) WHERE key = 'whatsapp-status'", [JSON.stringify({ wamid: id, to: phone.slice(-4), at: Date.now(), status: "sent" })]);
}

export async function removeWhatsApp(grant: Grant, code: string) {
  requireTeamAction(grant, "platform.whatsapp");
  const saved = await connection();
  await requireFreshCode(grant.accountId, code);
  // Best effort: the keys may be the very thing that no longer works.
  await (async () => disconnect(openWhatsApp(saved)))().catch(() => undefined);
  await save(grant, "whatsapp", null, "WhatsApp disconnected", async (db) => {
    await db.query("DELETE FROM vm.platform_setting WHERE key = 'whatsapp-status'");
    await tellAdmins(db, "VyapaarMate's WhatsApp was disconnected", `${who(grant)} removed the WhatsApp keys saved in Settings. Order updates and offers stop going by themselves until it is connected again.`);
  });
  kickJobs();
}
