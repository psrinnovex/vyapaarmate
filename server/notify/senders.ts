/**
 * Outgoing codes, links and messages. The driver is chosen by environment:
 *   VM_OTP_DRIVER   = log (development) | whatsapp (Meta WhatsApp Cloud API authentication template)
 *   VM_EMAIL_DRIVER = log (development) | resend
 *   VM_MSG_DRIVER   = log (development) | whatsapp
 * In development every send is printed to the server log instead.
 */

import type { Email } from "./email";
import { refusal, templateValues } from "./whatsapp";

const GRAPH = "https://graph.facebook.com/v21.0";

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

async function post(url: string, body: unknown, headers: Record<string, string>) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  if (!response.ok) {
    const text = await response.text();
    // WhatsApp refusals that won't pass on a retry are thrown as WhatsAppRefused (./whatsapp).
    throw (url.startsWith(GRAPH) ? refusal(response.status, text) : null) ?? new Error(`${new URL(url).host} answered ${response.status}: ${text.slice(0, 300)}`);
  }
  return response.json().catch(() => ({}));
}

function localDatabase() {
  try {
    const host = new URL(process.env.VM_DATABASE_URL || process.env.DATABASE_URL || "").hostname;
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  } catch {
    return false;
  }
}

/**
 * Testing only: codes are printed, and returned to the screen so testing needs no phone. In
 * development; or a production build checked locally with VM_SHOW_TEST_CODES=true, which works
 * only against a database on this machine, so a live deployment can never show codes.
 */
export function showCodesInDevelopment(channel?: "phone" | "email") {
  const phoneLogs = (process.env.VM_OTP_DRIVER ?? (process.env.NODE_ENV === "production" ? "whatsapp" : "log")) === "log";
  const emailLogs = (process.env.VM_EMAIL_DRIVER ?? "log") === "log";
  // A code is shown only when its own route just prints; with no route named, both must print.
  const logs = channel === "phone" ? phoneLogs : channel === "email" ? emailLogs : phoneLogs && emailLogs;
  if (!logs) return false;
  if (process.env.NODE_ENV !== "production") return true;
  return process.env.VM_SHOW_TEST_CODES === "true" && localDatabase();
}

/**
 * Where sign-in codes can go right now. A "log" driver only prints, so it counts in development
 * (and a local production check that shows codes), never on a live site.
 */
export function codeRoutes(): { phone: boolean; email: boolean } {
  const otp = process.env.VM_OTP_DRIVER ?? (process.env.NODE_ENV === "production" ? "whatsapp" : "log");
  const mail = process.env.VM_EMAIL_DRIVER ?? "log";
  return {
    phone: otp === "log" ? showCodesInDevelopment("phone") : otp === "whatsapp" && Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN),
    email: mail === "log" ? showCodesInDevelopment("email") : mail === "resend" && Boolean(process.env.RESEND_API_KEY && process.env.VM_EMAIL_FROM)
  };
}

/**
 * The "log" drivers print codes and messages only where testing needs them (development, or a
 * production build checked against a database on this machine). On a live site a log line says
 * that something went, never the code, the message or the full number or address.
 */
const printable = () => process.env.NODE_ENV !== "production" || (process.env.VM_SHOW_TEST_CODES === "true" && localDatabase());
export const hidden = (to: string) => (to.includes("@") ? `${to.slice(0, 1)}•••@${to.split("@")[1]}` : `••••••${to.slice(-4)}`);

export async function sendCode(phone: string, code: string) {
  const driver = process.env.VM_OTP_DRIVER ?? (process.env.NODE_ENV === "production" ? "whatsapp" : "log");
  if (driver === "log") {
    console.log(printable() ? `[code] ${phone}: ${code}` : `[code] to ${hidden(phone)}: not printed on a live site`);
    return;
  }
  if (driver === "whatsapp") {
    // An approved "authentication" template with a copy-code button.
    await post(
      `${GRAPH}/${need("WHATSAPP_PHONE_NUMBER_ID")}/messages`,
      {
        messaging_product: "whatsapp",
        to: `91${phone}`,
        type: "template",
        template: {
          name: process.env.VM_WA_OTP_TEMPLATE ?? "vyapaarmate_code",
          language: { code: "en" },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }
          ]
        }
      },
      { Authorization: `Bearer ${need("WHATSAPP_ACCESS_TOKEN")}` }
    );
    return;
  }
  throw new Error(`Unknown VM_OTP_DRIVER ${driver}.`);
}

/** Sends one email built with server/notify/email.ts (plain text and HTML from the same layout). */
export async function sendEmail(to: string, email: Email) {
  const driver = process.env.VM_EMAIL_DRIVER ?? "log";
  if (driver === "log") {
    console.log(printable() ? `[email] to ${to}: ${email.subject}\n${email.text}` : `[email] to ${hidden(to)}: not printed on a live site`);
    return;
  }
  if (driver === "resend") {
    const replyTo = process.env.VM_EMAIL_REPLY_TO?.trim();
    await post(
      "https://api.resend.com/emails",
      { from: need("VM_EMAIL_FROM"), to: [to], subject: email.subject, text: email.text, html: email.html, ...(replyTo ? { reply_to: replyTo } : {}) },
      { Authorization: `Bearer ${need("RESEND_API_KEY")}` }
    );
    return;
  }
  throw new Error(`Unknown VM_EMAIL_DRIVER ${driver}.`);
}

/**
 * Whether WhatsApp messages really go from this site: the Cloud API is set up, or (testing only) the
 * log stands in for it. Campaigns wait until it does, so offers never pile up as "send by hand".
 */
export function whatsAppLive() {
  const driver = process.env.VM_MSG_DRIVER ?? "log";
  if (driver === "log") return printable();
  return driver === "whatsapp" && Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN);
}

/**
 * Free-form text, which WhatsApp delivers only within 24 hours of the customer writing to us: the
 * answer to a reply or a STOP. Messages a business starts go in a template (sendWhatsAppTemplate).
 * `sent` is false when it only reached the log on a live site (WhatsApp not set up). In development
 * the log stands in for WhatsApp.
 */
export async function sendWhatsApp(phone: string, text: string): Promise<{ id: string | null; sent: boolean }> {
  const driver = process.env.VM_MSG_DRIVER ?? "log";
  if (driver === "log") {
    console.log(printable() ? `[whatsapp] ${phone}: ${text}` : `[whatsapp] to ${hidden(phone)}: not printed on a live site`);
    return { id: null, sent: printable() };
  }
  if (driver === "whatsapp") {
    const result = (await post(
      `${GRAPH}/${need("WHATSAPP_PHONE_NUMBER_ID")}/messages`,
      { messaging_product: "whatsapp", to: `91${phone}`, type: "text", text: { body: text.slice(0, 4000) } },
      { Authorization: `Bearer ${need("WHATSAPP_ACCESS_TOKEN")}` }
    )) as { messages?: { id: string }[] };
    return { id: result.messages?.[0]?.id ?? null, sent: true };
  }
  throw new Error(`Unknown VM_MSG_DRIVER ${driver}.`);
}

/**
 * A business-started WhatsApp message, in an approved template (docs/whatsapp.md): "update" for
 * order updates and team invites, "offer" for campaigns and reminders. Both carry the shop's name,
 * as the messages go from VyapaarMate's one number. `id` is WhatsApp's message id, for the
 * delivery and read receipts.
 */
export async function sendWhatsAppTemplate(phone: string, kind: "update" | "offer", shopName: string, text: string): Promise<{ id: string | null; sent: boolean }> {
  const driver = process.env.VM_MSG_DRIVER ?? "log";
  const { shop, body } = templateValues(shopName, text);
  if (driver === "log") {
    console.log(printable() ? `[whatsapp ${kind}] ${phone}: ${shop}: ${body}` : `[whatsapp ${kind}] to ${hidden(phone)}: not printed on a live site`);
    return { id: null, sent: printable() };
  }
  if (driver === "whatsapp") {
    const name = kind === "offer" ? process.env.VM_WA_OFFER_TEMPLATE || "vyapaarmate_offer" : process.env.VM_WA_UPDATE_TEMPLATE || "vyapaarmate_update";
    const result = (await post(
      `${GRAPH}/${need("WHATSAPP_PHONE_NUMBER_ID")}/messages`,
      {
        messaging_product: "whatsapp",
        to: `91${phone}`,
        type: "template",
        template: {
          name,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en" },
          components: [{ type: "body", parameters: [{ type: "text", text: shop }, { type: "text", text: body }] }]
        }
      },
      { Authorization: `Bearer ${need("WHATSAPP_ACCESS_TOKEN")}` }
    )) as { messages?: { id: string }[] };
    return { id: result.messages?.[0]?.id ?? null, sent: true };
  }
  throw new Error(`Unknown VM_MSG_DRIVER ${driver}.`);
}
