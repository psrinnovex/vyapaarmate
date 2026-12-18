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
  phone: string;
  at: number;
  /** Meta's error code when it failed (131050: the customer turned off marketing messages). */
  code?: number;
}

export interface WaInbound {
  wamid: string;
  phone: string;
  at: number;
  text: string;
  /** The message of ours it answers, when the customer replied to one. */
  replyTo: string | null;
}

export interface WaEvents {
  statuses: WaStatus[];
  inbound: WaInbound[];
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

/**
 * Only what we use from a webhook: message ids, statuses, numbers and the words of a reply. The
 * customer's WhatsApp profile name and everything else in the body are not kept.
 */
export function readWebhook(payload: unknown, phoneNumberId: string | undefined): WaEvents {
  const out: WaEvents = { statuses: [], inbound: [] };
  const body = obj(payload);
  if (body.object !== "whatsapp_business_account") return out;
  for (const entry of list(body.entry)) {
    for (const change of list(entry.changes)) {
      if (change.field !== "messages") continue;
      const value = obj(change.value);
      // Another number on the same WhatsApp account is not ours to handle.
      if (phoneNumberId && str(obj(value.metadata).phone_number_id) !== phoneNumberId) continue;
      for (const s of list(value.statuses)) {
        const status = str(s.status);
        const phone = indianPhone(str(s.recipient_id));
        if (!s.id || !phone || !["sent", "delivered", "read", "failed"].includes(status)) continue;
        const code = Number(list(s.errors)[0]?.code);
        out.statuses.push({ wamid: str(s.id), status: status as WaStatus["status"], phone, at: Number(s.timestamp) * 1000 || Date.now(), ...(Number.isFinite(code) ? { code } : {}) });
      }
      for (const m of list(value.messages)) {
        const phone = indianPhone(str(m.from));
        if (!m.id || !phone) continue;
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

/**
 * Errors worth trying again (rate limits, Meta being down). Any other refusal (a number not on
 * WhatsApp, a template not approved yet, the customer having turned off offers) will not change
 * by waiting, so the message shows as not sent straight away.
 */
const TRY_AGAIN = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131056, 133004]);

export class WhatsAppRefused extends Error {
  constructor(
    readonly code: number,
    message: string
  ) {
    super(message);
  }
}

/** Reads Meta's error body; returns a WhatsAppRefused for errors that won't pass on a retry. */
export function refusal(status: number, body: string): WhatsAppRefused | null {
  if (status !== 400 && status !== 404) return null;
  let error: Obj = {};
  try {
    error = obj(obj(JSON.parse(body)).error);
  } catch {
    return null;
  }
  const code = Number(error.code);
  if (!Number.isFinite(code) || TRY_AGAIN.has(code)) return null;
  return new WhatsAppRefused(code, `WhatsApp refused it (${code}): ${str(error.message).slice(0, 200)}`);
}

/** Meta's code for "this customer turned off marketing messages in WhatsApp". */
export const OFFERS_TURNED_OFF = 131050;

/** A reply's own id in our data, the same however many times Meta sends it. */
export const replyId = (wamid: string) => `m_wa_${createHash("sha256").update(wamid).digest("hex").slice(0, 24)}`;

/** A webhook's id for storing it once: Meta sends the same body again when it retries. */
export const webhookId = (raw: string) => createHash("sha256").update(raw).digest("hex");
