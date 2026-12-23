import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * WhatsApp Cloud API: the parts that need no database. Messages go from VyapaarMate's one
 * WhatsApp number, each in the business's own name, through two approved templates
 * (docs/whatsapp.md): order updates (utility) and offers (marketing). Meta calls our webhook with
 * how far each message got and with what customers write back.
 */

/** The template a message goes out in: offers and reminders are marketing, the rest are updates. */
export const templateKind = (kind: string): "offer" | "update" => (kind === "offer" || kind === "reminder" ? "offer" : "update");

/**
 * The two template values: the shop's name and the message without the "Shop name: " that starts
 * it. Meta refuses values with new lines, tabs or more than 4 spaces in a row.
 */
export function templateValues(shopName: string, text: string) {
  const body = shopName && text.startsWith(`${shopName}: `) ? text.slice(shopName.length + 2) : text;
  const clean = (value: string, max: number) =>
    value
      .replace(/[\r\n\t]+/g, " ")
      .replace(/ {4,}/g, "   ")
      .trim()
      .slice(0, max);
  return { shop: clean(shopName, 60) || "A shop", body: clean(body, 900) };
}

/** Meta signs each webhook body with the app secret: X-Hub-Signature-256 is "sha256=" and the hex HMAC. */
export function signedByMeta(raw: string, header: string | null, secret: string) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const given = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", secret).update(raw, "utf8").digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The verify token check when Meta first connects the webhook, in constant time. */
export function sameToken(given: string, expected: string) {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return Boolean(expected) && timingSafeEqual(a, b);
}

export interface WaStatus {
  wamid: string;
  status: "sent" | "delivered" | "read" | "failed";
  at: number;
  /** Meta's error code when it failed (131050: the customer turned off marketing messages). */
  code?: number;
}

export interface WaInbound {
  wamid: string;
  /** Their mobile number; null when WhatsApp hides it because they use a username. */
  phone: string | null;
  at: number;
  text: string;
  /** The message of ours it answers, when the customer replied to one. */
  replyTo: string | null;
}

export interface WaEvents {
  statuses: WaStatus[];
  inbound: WaInbound[];
  /** Numbers that turned off every business's offers from us in WhatsApp's own settings. */
  stops: string[];
  /** Something about our account changed (a template, the number, a restriction): ask Meta how it stands. */
  account: boolean;
}

type Obj = Record<string, unknown>;
const list = (value: unknown): Obj[] => (Array.isArray(value) ? value.filter((v): v is Obj => Boolean(v) && typeof v === "object") : []);
const obj = (value: unknown): Obj => (value && typeof value === "object" ? (value as Obj) : {});
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** An Indian mobile number from WhatsApp's "919876543210"; anything else is not one of our customers. */
export function indianPhone(waId: string) {
  const digits = waId.replace(/\D/g, "");
  const phone = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 10 ? digits : "";
  return /^[6-9]\d{9}$/.test(phone) ? phone : null;
}

/** The button under a sign-in code for someone who didn't ask for it: not a message to a shop. */
const NOT_MY_CODE = "DID_NOT_REQUEST_CODE";

/**
 * Only what we use from a webhook: message ids, statuses, numbers and the words of a reply. The
 * customer's WhatsApp profile name and everything else in the body are not kept.
 */
export function readWebhook(payload: unknown, ours: { phoneId: string | null; wabaId: string | null }): WaEvents {
  const out: WaEvents = { statuses: [], inbound: [], stops: [], account: false };
  const body = obj(payload);
  if (body.object !== "whatsapp_business_account") return out;
  for (const entry of list(body.entry)) {
    for (const change of list(entry.changes)) {
      const value = obj(change.value);
      if (change.field !== "messages" && change.field !== "user_preferences") {
        if (ours.wabaId && str(entry.id) === ours.wabaId) out.account = true;
        continue;
      }
      // Another number on the same WhatsApp account is not ours to handle.
      if (ours.phoneId && str(obj(value.metadata).phone_number_id) !== ours.phoneId) continue;
      for (const p of list(value.user_preferences)) {
        const phone = indianPhone(str(p.wa_id));
        // Turning them on again there doesn't undo a STOP to one shop, so only "stop" is used.
        if (phone && p.category === "marketing_messages" && p.value === "stop") out.stops.push(phone);
      }
      for (const s of list(value.statuses)) {
        const status = str(s.status);
        if (!s.id || !["sent", "delivered", "read", "failed"].includes(status)) continue;
        const code = Number(list(s.errors)[0]?.code);
        out.statuses.push({ wamid: str(s.id), status: status as WaStatus["status"], at: Number(s.timestamp) * 1000 || Date.now(), ...(Number.isFinite(code) ? { code } : {}) });
      }
      for (const m of list(value.messages)) {
        // A number from another country is not one of our customers; a hidden one may answer a message of ours.
        const phone = indianPhone(str(m.from));
        if (!m.id || (m.from && !phone)) continue;
        // "system" says a customer changed their number: WhatsApp's words, not theirs.
        if (m.type === "system" || obj(m.button).payload === NOT_MY_CODE) continue;
        const interactive = obj(m.interactive);
        const text =
          str(obj(m.text).body) ||
          str(obj(m.button).text) ||
          str(obj(interactive.button_reply).title) ||
          str(obj(interactive.list_reply).title) ||
          str(obj(m[str(m.type)]).caption) ||
          (m.type ? `(${str(m.type)})` : "");
        out.inbound.push({ wamid: str(m.id), phone, at: Number(m.timestamp) * 1000 || Date.now(), text: text.slice(0, 1000), replyTo: str(obj(m.context).id) || null });
      }
    }
  }
  return out;
}

/** Meta's code for "this customer turned off marketing messages in WhatsApp". */
export const OFFERS_TURNED_OFF = 131050;

/** A reply's own id in our data, the same however many times Meta sends it. */
export const replyId = (wamid: string) => `m_wa_${createHash("sha256").update(wamid).digest("hex").slice(0, 24)}`;

/** A webhook's id for storing it once: Meta sends the same body again when it retries. */
export const webhookId = (raw: string) => createHash("sha256").update(raw).digest("hex");
