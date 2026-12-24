import { templateSends, templateWaits, WA_KINDS, WA_KIND_NAME, type WaKind, type WhatsAppStatus } from "@/features/whatsapp-setup";
import { HttpError } from "@/server/http";
import { appUrl } from "@/server/payments/provider";
import { graph, WhatsAppError, WhatsAppRefused } from "./graph";
import { WA_LANGUAGE, WA_TEMPLATES } from "./whatsapp-templates";
import type { WhatsAppConnection } from "./whatsapp-settings";

/**
 * Connecting VyapaarMate's WhatsApp number with Meta, step by step as Meta documents it: check the
 * keys, register the number for sending, point the webhook at us, submit the three templates, and
 * read back how everything stands. Each step looks first and changes only what is missing, so it can
 * run again at any time. Nothing here reads or writes our database (server/admin/whatsapp.ts does).
 */

/** Meta's pages for these steps, in its own words, so an Admin finds them. */
const MANAGER = "WhatsApp Manager";

export const webhookUrl = () => `${appUrl()}/api/v2/webhooks/whatsapp`;

/** What Meta tells us about: messages and receipts, the templates, the number, the account, and offers turned off in WhatsApp. */
const FIELDS = ["messages", "message_template_status_update", "template_category_update", "account_update", "phone_number_quality_update", "phone_number_name_update", "user_preferences"];

const SCOPES = ["whatsapp_business_messaging", "whatsapp_business_management"] as const;

const DAY = 86_400_000;
/** From here on Meta doesn't deliver for businesses in India billed in another currency. */
const RUPEES_BY = Date.UTC(2027, 0, 1);

const noAnswer = () => new HttpError(503, "Meta didn't answer, so nothing was saved. Try again in a minute");

/** Meta's codes for something this app or account may not do. */
const NOT_ALLOWED = [3, 10, 200];

/** Meta said no, rather than not answering: the keys, an id or a permission is wrong. */
const saidNo = (error: unknown) => error instanceof WhatsAppRefused || (error instanceof WhatsAppError && [...NOT_ALLOWED, 190].includes(error.code));

/** Meta's own reason, as a line of ours: its sentence for people when there is one, else its code. */
function reason(error: unknown) {
  if (!(error instanceof WhatsAppError)) return "Meta didn't answer";
  if (error.said) return `Meta says: ${error.said.replace(/[.\s]+$/, "")}`;
  // 1 and 2 are Meta's own trouble, not an answer about us.
  return error.code > 2 ? `Meta refused with error ${error.code}` : "Meta didn't answer";
}

// ---------------------------------------------------------------- the keys

interface TokenFacts {
  data?: { app_id?: string; application?: string; is_valid?: boolean; expires_at?: number; scopes?: string[] };
}

type Keys = Pick<WhatsAppConnection, "appId" | "wabaId" | "secret" | "token">;

const aboutToken = async (keys: Keys) => (await graph<TokenFacts>("debug_token", { token: keys, query: { input_token: keys.token } })).data;

/** Asks Meta whether the pasted keys belong together and may do the work. Throws, in plain words, when they don't. */
export async function checkKeys(keys: Keys) {
  let token: TokenFacts["data"];
  try {
    token = await aboutToken(keys);
  } catch (error) {
    if (saidNo(error)) throw new HttpError(400, "Meta doesn't accept this App ID with this App secret. Copy both again from the app's Settings, Basic");
    throw noAnswer();
  }
  if (!token?.is_valid) throw new HttpError(400, "This access token doesn't work: it has expired or wasn't copied whole. Generate a new one for the system user");
  if (token.app_id !== keys.appId) throw new HttpError(400, `This access token was made for another app${token.application ? `, ${token.application}` : ""}. Generate one with this app chosen`);
  const missing = SCOPES.filter((scope) => !token.scopes?.includes(scope));
  if (missing.length) throw new HttpError(400, `This access token may not ${missing.length === 2 ? "manage or send WhatsApp messages" : missing[0] === SCOPES[0] ? "send messages" : "manage the account"}. Generate it again with ${missing.join(" and ")} ticked`);
  try {
    await graph(keys.wabaId, { token: keys.token, query: { fields: "id,name" } });
  } catch (error) {
    if (saidNo(error)) throw new HttpError(400, "The system user can't open this WhatsApp Business Account. Check the account ID, and give the system user full access to the account in Business settings");
    throw noAnswer();
  }
}

// ---------------------------------------------------------------- the number

interface PhoneFacts {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  status?: string;
  quality_rating?: string;
  code_verification_status?: string;
}

/** Registered for sending, whatever Meta thinks of its quality. */
const REGISTERED = ["CONNECTED", "FLAGGED", "RATE_LIMITED", "RESTRICTED"];

/** The account's numbers, without the test number Meta gives every account (it reaches five people at most). */
async function numbersOf(c: Keys) {
  const { data = [] } = await graph<{ data?: PhoneFacts[] }>(`${c.wabaId}/phone_numbers`, { token: c.token, query: { fields: "id,display_phone_number,verified_name,status,quality_rating,code_verification_status", limit: "50" } });
  return data.filter((phone) => phone.verified_name !== "Test Number");
}

const REGISTER: Record<number, string> = {
  133006: `Meta hasn't verified this number yet. Finish adding it in ${MANAGER}, Phone numbers, with the code Meta sends to it`,
  133008: "Too many tries with a wrong PIN, so Meta made this number wait. Try again later",
  133009: "The PIN was tried too quickly. Try again in a few minutes",
  133015: "This number was removed from WhatsApp a moment ago. Try again in five minutes",
  133016: "This number was registered too often. Meta allows it again after three days"
};

async function register(c: WhatsAppConnection, phoneId: string, pin: string): Promise<{ ok: true } | { ok: false; wrongPin: boolean; problem: string }> {
  try {
    await graph(`${phoneId}/register`, { token: c.token, method: "POST", body: { messaging_product: "whatsapp", pin } });
    return { ok: true };
  } catch (error) {
    const code = error instanceof WhatsAppError ? error.code : 0;
    return { ok: false, wrongPin: code === 133005, problem: REGISTER[code] ?? `The number couldn't be registered for sending. ${reason(error)}` };
  }
}

// ---------------------------------------------------------------- the webhook

interface AppSubscription {
  object?: string;
  callback_url?: string;
  active?: boolean;
  fields?: ({ name?: string } | string)[];
}

/** Whether Meta sends this app's WhatsApp events to us, and this account's events to this app. */
async function webhookStands(c: WhatsAppConnection) {
  const [app, account] = await Promise.all([
    graph<{ data?: AppSubscription[] }>(`${c.appId}/subscriptions`, { token: c }),
    graph<{ data?: { whatsapp_business_api_data?: { id?: string } }[] }>(`${c.wabaId}/subscribed_apps`, { token: c.token })
  ]);
  const ours = app.data?.find((s) => s.object === "whatsapp_business_account");
  const fields = (ours?.fields ?? []).map((field) => (typeof field === "string" ? field : field.name));
  return {
    app: ours?.callback_url === webhookUrl() && ours.active !== false && FIELDS.every((field) => fields.includes(field)),
    /** Enough to hear customers and receipts, though a notice may be missing. */
    hears: ours?.callback_url === webhookUrl() && ours.active !== false && fields.includes("messages"),
    account: Boolean(account.data?.some((a) => a.whatsapp_business_api_data?.id === c.appId))
  };
}

async function webhook(c: WhatsAppConnection, fix: boolean): Promise<{ on: boolean; problem?: string }> {
  let stands = await webhookStands(c);
  let failed: unknown;
  if (fix && (!stands.app || !stands.account)) {
    // Meta calls our address at once, with this token, and waits for the answer.
    if (!stands.app) {
      await graph(`${c.appId}/subscriptions`, { token: c, method: "POST", body: { object: "whatsapp_business_account", callback_url: webhookUrl(), verify_token: c.verify, fields: FIELDS.join(","), include_values: true } }).catch((error: unknown) => (failed = error));
    }
    if (!stands.account) await graph(`${c.wabaId}/subscribed_apps`, { token: c.token, method: "POST" }).catch((error: unknown) => (failed ??= error));
    stands = await webhookStands(c);
  }
  if (stands.hears && stands.account) return { on: true };
  return { on: false, problem: `Receipts, replies and STOP don't reach VyapaarMate yet.${failed ? ` ${reason(failed)}` : ""}` };
}

// ---------------------------------------------------------------- the templates

interface TemplateFacts {
  name: string;
  status: string;
  category?: string;
  language?: string;
  rejected_reason?: string;
}

/** Reads how the templates stand, and submits those of `send` that the account doesn't have. */
async function templates(c: WhatsAppConnection, send: readonly WaKind[]): Promise<Pick<WhatsAppStatus, "templates"> & { problem?: string; codeRefused: boolean }> {
  const { data = [] } = await graph<{ data?: TemplateFacts[] }>(`${c.wabaId}/message_templates`, { token: c.token, query: { fields: "name,status,category,language,rejected_reason", limit: "200" } });
  const found: WhatsAppStatus["templates"] = {};
  const failed: string[] = [];
  let codeRefused = false;
  await Promise.all(
    WA_KINDS.map(async (kind) => {
      const { name, category, sends } = WA_TEMPLATES[kind];
      const facts = data.find((one) => one.name === name && one.language === WA_LANGUAGE);
      if (facts) {
        found[kind] = { status: facts.status, category: facts.category ?? null, reason: facts.rejected_reason && facts.rejected_reason !== "NONE" ? facts.rejected_reason : null };
      } else if (send.includes(kind)) {
        try {
          const made = await graph<{ status?: string; category?: string }>(`${c.wabaId}/message_templates`, { token: c.token, method: "POST", body: { name, language: WA_LANGUAGE, category, ...sends } });
          found[kind] = { status: made.status ?? "PENDING", category: made.category ?? category, reason: null };
        } catch (error) {
          failed.push(`${WA_KIND_NAME[kind]}: ${reason(error)}`);
          // Not a fault in the template: Meta takes one for codes only from an account it trusts with more people.
          if (kind === "code" && error instanceof WhatsAppError && NOT_ALLOWED.includes(error.code)) codeRefused = true;
        }
      }
    })
  );
  const dearer = found.update && found.update.category !== "UTILITY" && templateSends(found.update);
  const problem = failed.length ? `Meta didn't take a template. ${failed.join("; ")}` : dearer ? "Meta counts order updates as marketing, which costs more for each message" : undefined;
  return { templates: found, codeRefused, ...(problem ? { problem } : {}) };
}

// ---------------------------------------------------------------- whether messages can go

interface Health {
  health_status?: { can_send_message?: string; entities?: { entity_type?: string; can_send_message?: string; errors?: { error_code?: number; error_description?: string }[]; additional_info?: string[] }[] };
  whatsapp_business_manager_messaging_limit?: string;
}

async function health(c: WhatsAppConnection, phoneId: string, now: number) {
  const [phone, account] = await Promise.all([
    graph<Health>(phoneId, { token: c.token, query: { fields: "health_status,whatsapp_business_manager_messaging_limit" } }),
    graph<{ currency?: string }>(c.wabaId, { token: c.token, query: { fields: "currency" } }).catch(() => ({ currency: undefined }))
  ]);
  const sending = phone.health_status?.can_send_message ?? null;
  const said = (phone.health_status?.entities ?? []).filter((e) => e.can_send_message !== "AVAILABLE").flatMap((e) => [...(e.errors ?? []).map((one) => one.error_description), ...(e.additional_info ?? [])]);
  const problems = [...new Set(said.filter((line): line is string => Boolean(line)).map((line) => line.trim().slice(0, 300).replace(/\.$/, "")))].slice(0, 3);
  if (account.currency && account.currency !== "INR") {
    problems.push(`This account is billed in ${account.currency}. ${now > RUPEES_BY ? "Meta no longer delivers" : "From 1 January 2027 Meta doesn't deliver"} for businesses in India billed in another currency: change it to INR in ${MANAGER}`);
  }
  const limit = /^TIER_(\d+)(K?)$/.exec(phone.whatsapp_business_manager_messaging_limit ?? "");
  return { sending, limit: limit ? Number(limit[1]) * (limit[2] ? 1000 : 1) : null, problem: problems.join(" ") || undefined };
}

// ---------------------------------------------------------------- all of it

export interface SetUp {
  /** What was known until now: a part Meta doesn't answer about stays as it was. */
  before: WhatsAppStatus | null;
  /** Change what is missing at Meta (an Admin asked), or only look (the regular check, which may still send a refused sign-in code template again). */
  fix: boolean;
  /** Keeps the number and its PIN, before Meta is asked to register it. */
  keep: (part: { phoneId: string; pin?: string | null }) => Promise<void>;
  newPin: () => string;
  now: number;
}

/** Runs every step and answers with how things stand. A step that fails says so in `problems`, and the others still run. */
export async function setUp(c: WhatsAppConnection, { before, fix, keep, newPin, now }: SetUp): Promise<WhatsAppStatus> {
  const blank: WhatsAppStatus = { checkedAt: now, tokenEnds: null, numbers: [], number: null, needsPin: false, webhook: false, templates: {}, sending: null, limit: null, problems: {} };
  const status: WhatsAppStatus = { ...blank, ...before, checkedAt: now, problems: {} };
  try {
    const token = await aboutToken(c);
    if (!token?.is_valid) {
      // Without a working token nothing else can be asked, and nothing goes.
      status.problems.keys = "The access token no longer works, so no message goes. Generate a new one and save it here";
      if (status.number) status.number = { ...status.number, on: false };
      return status;
    }
    status.tokenEnds = token.expires_at ? token.expires_at * 1000 : null;
  } catch (error) {
    if (!saidNo(error)) throw error;
    // Messages still go with the token; what Meta sends us is signed with the new secret.
    status.problems.keys = "Meta no longer accepts the App secret, so receipts, replies and STOP don't reach VyapaarMate. Save the new one here";
  }

  const number = async () => {
    const all = await numbersOf(c);
    status.needsPin = false;
    status.numbers = all.map((p) => ({ id: p.id, number: p.display_phone_number ?? "", name: p.verified_name ?? "" }));
    const phone = all.find((p) => p.id === c.phoneId) ?? (all.length === 1 && !c.phoneId ? all[0] : undefined);
    if (!phone) {
      status.number = null;
      status.problems.number = all.length ? (c.phoneId ? "The number is no longer in this account. Choose another" : "Choose the number messages go from") : `This account has no number of its own yet. Add one in ${MANAGER}, Phone numbers`;
      return;
    }
    if (phone.id !== c.phoneId && fix) await keep({ phoneId: phone.id });
    let on = REGISTERED.includes(phone.status ?? "");
    if (!on && fix) {
      const pin = c.pin ?? newPin();
      // Kept first: once Meta has it, the number can't be registered again without it.
      if (!c.pin) await keep({ phoneId: phone.id, pin });
      const done = await register(c, phone.id, pin);
      on = done.ok;
      if (!done.ok) {
        status.problems.number = done.wrongPin ? `This number has a two-step PIN of its own. Enter it, or turn two-step verification off in ${MANAGER} and check again` : done.problem;
        status.needsPin = done.wrongPin;
        if (done.wrongPin) await keep({ phoneId: phone.id, pin: null });
      }
    } else if (!on) {
      status.problems.number = phone.code_verification_status === "NOT_VERIFIED" ? REGISTER[133006] : "The number isn't registered for sending. Press Check again to register it";
    }
    status.number = { number: phone.display_phone_number ?? "", name: phone.verified_name ?? "", on, quality: phone.quality_rating ?? null };
    if (!on) return;
    try {
      const { sending, limit, problem } = await health(c, phone.id, now);
      Object.assign(status, { sending, limit });
      if (problem) status.problems.sending = problem;
    } catch (error) {
      status.problems.sending = `Whether messages can go wasn't read. ${reason(error)}`;
    }
  };

  let refused = false;
  const readTemplates = (send: readonly WaKind[]) =>
    templates(c, send)
      .then(({ templates: found, problem, codeRefused }) => {
        status.templates = found;
        refused = codeRefused;
        if (problem) status.problems.templates = problem;
      })
      .catch((error: unknown) => (status.problems.templates = `The templates weren't read. ${reason(error)}`));

  await Promise.all([
    number().catch((error: unknown) => (status.problems.number = `The numbers weren't read. ${reason(error)}`)),
    webhook(c, fix)
      .then(({ on, problem }) => {
        status.webhook = on;
        if (problem) status.problems.webhook = problem;
      })
      .catch((error: unknown) => (status.problems.webhook = `The webhook wasn't read. ${reason(error)}`)),
    readTemplates(fix ? WA_KINDS : [])
  ]);
  // The one thing a look changes: a higher limit is when Meta may take the sign-in code template it refused.
  if (!fix && c.codes && !status.templates.code && status.codeRefused !== undefined && (status.limit ?? 0) > status.codeRefused) await readTemplates(["code"]);
  if (refused) status.codeRefused = status.limit ?? 0;
  else if (status.templates.code) delete status.codeRefused;
  return status;
}

/** Stops this account's events coming to us. What stays at Meta (the number, the templates) is the business's own. */
export async function disconnect(c: WhatsAppConnection) {
  await graph(`${c.wabaId}/subscribed_apps`, { token: c.token, method: "DELETE" });
}

/** Whether Meta still has something to decide, so it is worth asking again soon. */
export const unsettled = (status: WhatsAppStatus) => status.sending === "BLOCKED" || WA_KINDS.some((kind) => templateWaits(status.templates[kind]));

const TOKEN_WARN = 10 * DAY;

/** What changed since the last look that the Admins should know, a line each. */
export function news(before: WhatsAppStatus | null, after: WhatsAppStatus): string[] {
  if (!before) return [];
  const lines: string[] = [];
  if (after.problems.keys && after.problems.keys !== before.problems.keys) lines.push(`${after.problems.keys}.`);
  if (!after.problems.keys && before.number?.on && !after.number?.on) lines.push("The number is no longer registered for sending, so no message goes.");
  if (before.webhook && !after.webhook) lines.push(after.problems.webhook ?? "Receipts, replies and STOP no longer reach VyapaarMate.");
  if (after.sending === "BLOCKED" && before.sending !== "BLOCKED") lines.push(`Meta has stopped messages from going. ${after.problems.sending ?? ""}`.trim());
  if (before.sending === "BLOCKED" && after.sending !== null && after.sending !== "BLOCKED") lines.push("Meta lets messages go again.");
  if (before.codeRefused !== undefined && after.templates.code && templateWaits(after.templates.code)) lines.push("Sign-in codes: Meta took the template this time and is looking at it. You'll hear when it decides.");
  if (before.codeRefused && (after.codeRefused ?? 0) > before.codeRefused) lines.push(`Sign-in codes: Meta refused the template again, at a limit of ${after.codeRefused!.toLocaleString("en-IN")} people a day. Codes keep going by email, and it is sent again if the limit rises.`);
  for (const kind of WA_KINDS) {
    const [was, is] = [before.templates[kind], after.templates[kind]];
    if (!is && templateSends(was)) lines.push(`${WA_KIND_NAME[kind]}: the template is no longer in the account. Press Check again in Settings to send it to Meta.`);
    if (!is || was?.status === is.status) continue;
    if (templateSends(is) && !templateSends(was)) lines.push(`${WA_KIND_NAME[kind]}: Meta approved the template, so ${GOES[kind]} now.`);
    else if (!templateSends(is) && !templateWaits(is)) lines.push(`${WA_KIND_NAME[kind]}: the template can't be used (${is.status.toLowerCase().replace(/_/g, " ")}). Open ${MANAGER}, Message templates.`);
  }
  if (after.tokenEnds && after.tokenEnds - after.checkedAt < TOKEN_WARN && !(before.tokenEnds === after.tokenEnds && before.tokenEnds - before.checkedAt < TOKEN_WARN)) {
    lines.push("The access token ends within 10 days. Generate a new one without an end date and save it, or messages stop.");
  }
  return lines;
}

const GOES: Record<WaKind, string> = { update: "order updates go by themselves", offer: "shops can send offers", code: "sign-in codes can go on WhatsApp" };
