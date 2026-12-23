/**
 * Outgoing codes, links and messages. WhatsApp goes from the number an Admin connected in Settings
 * (./whatsapp-settings). While none is, and for email, the driver is chosen by environment:
 *   VM_OTP_DRIVER   = log (development) | whatsapp (Meta WhatsApp Cloud API authentication template)
 *   VM_EMAIL_DRIVER = log (development) | resend
 *   VM_MSG_DRIVER   = log (development) | whatsapp
 * In development every send is printed to the server log instead.
 */

import type { Email } from "./email";
import { aboutOurAccount, graph } from "./graph";
import { templateValues } from "./whatsapp";
import { savedWhatsApp, whatsAppSender, whatsAppTemplate, type WhatsAppSender } from "./whatsapp-settings";

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

async function post(url: string, body: unknown, headers: Record<string, string>) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return response.json().catch(() => ({}));
}

/** One WhatsApp message; answers with its id, for the receipts. Refusals that won't pass on a retry are thrown as WhatsAppRefused (./graph). */
async function toWhatsApp(from: WhatsAppSender, phone: string, message: Record<string, unknown>) {
  try {
    const result = await graph<{ messages?: { id: string }[] }>(`${from.phoneId}/messages`, { token: from.token, method: "POST", body: { messaging_product: "whatsapp", to: `91${phone}`, ...message } });
    return result.messages?.[0]?.id ?? null;
  } catch (error) {
    // Our token, payment method or a template: ask Meta how the account stands, at most once in ten minutes.
    if (savedWhatsApp() && aboutOurAccount(error)) {
      const { enqueue } = await import("@/server/jobs/queue");
      await enqueue("whatsapp.check", {}, { dedupe: `whatsapp.check:refused:${Math.floor(Date.now() / 600_000)}` }).catch(() => undefined);
    }
    throw error;
  }
}

/** Codes by phone: on WhatsApp once an Admin turned that on and Meta approved the template; else as VM_OTP_DRIVER says. */
function codeDriver() {
  const driver = process.env.VM_OTP_DRIVER ?? (process.env.NODE_ENV === "production" ? "whatsapp" : "log");
  const saved = savedWhatsApp();
  if (saved?.codes && whatsAppSender() && whatsAppTemplate("code")) return "whatsapp";
  // The connected number doesn't send them, so nothing does.
  return saved && driver === "whatsapp" ? "off" : driver;
}

/** Messages: the connected number, else as VM_MSG_DRIVER says. */
const messageDriver = () => (savedWhatsApp() ? "whatsapp" : (process.env.VM_MSG_DRIVER ?? "log"));
const messageSender = () => (messageDriver() === "whatsapp" ? whatsAppSender() : null);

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
  const phoneLogs = codeDriver() === "log";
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
  const otp = codeDriver();
  const mail = process.env.VM_EMAIL_DRIVER ?? "log";
  return {
    phone: otp === "log" ? showCodesInDevelopment("phone") : otp === "whatsapp" && whatsAppSender() !== null,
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
  const driver = codeDriver();
  if (driver === "log") {
    console.log(printable() ? `[code] ${phone}: ${code}` : `[code] to ${hidden(phone)}: not printed on a live site`);
    return;
  }
  const from = whatsAppSender();
  const template = whatsAppTemplate("code");
  if (driver !== "whatsapp" || !from || !template) throw new Error("Codes on WhatsApp are not set up.");
  // An approved "authentication" template with a copy-code button.
  await toWhatsApp(from, phone, {
    type: "template",
    template: {
      name: template.name,
      language: { code: template.language },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }
      ]
    }
  });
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
 * Whether offers really go from this site: the number is connected and Meta approved their template,
 * or (testing only) the log stands in for WhatsApp. Campaigns wait until then, so offers never pile
 * up as "send by hand".
 */
export function whatsAppLive() {
  if (messageDriver() === "log") return printable();
  return messageSender() !== null && whatsAppTemplate("offer") !== null;
}

/**
 * Free-form text, which WhatsApp delivers only within 24 hours of the customer writing to us: the
 * answer to a reply or a STOP. Messages a business starts go in a template (sendWhatsAppTemplate).
 * `sent` is false when it did not go: WhatsApp isn't set up on this site, or the number isn't ready
 * yet. In development the log stands in for WhatsApp.
 */
export async function sendWhatsApp(phone: string, text: string): Promise<{ id: string | null; sent: boolean }> {
  if (messageDriver() === "log") {
    console.log(printable() ? `[whatsapp] ${phone}: ${text}` : `[whatsapp] to ${hidden(phone)}: not printed on a live site`);
    return { id: null, sent: printable() };
  }
  const from = messageSender();
  if (!from) return { id: null, sent: false };
  return { id: await toWhatsApp(from, phone, { type: "text", text: { body: text.slice(0, 4000) } }), sent: true };
}

/**
 * A business-started WhatsApp message, in an approved template (docs/whatsapp.md): "update" for
 * order updates and team invites, "offer" for campaigns and reminders. Both carry the shop's name,
 * as the messages go from VyapaarMate's one number. `id` is WhatsApp's message id, for the
 * delivery and read receipts.
 */
export async function sendWhatsAppTemplate(phone: string, kind: "update" | "offer", shopName: string, text: string): Promise<{ id: string | null; sent: boolean }> {
  const { shop, body } = templateValues(shopName, text);
  if (messageDriver() === "log") {
    console.log(printable() ? `[whatsapp ${kind}] ${phone}: ${shop}: ${body}` : `[whatsapp ${kind}] to ${hidden(phone)}: not printed on a live site`);
    return { id: null, sent: printable() };
  }
  const from = messageSender();
  const template = whatsAppTemplate(kind);
  if (!from || !template) return { id: null, sent: false };
  const id = await toWhatsApp(from, phone, {
    type: "template",
    template: { name: template.name, language: { code: template.language }, components: [{ type: "body", parameters: [{ type: "text", text: shop }, { type: "text", text: body }] }] }
  });
  return { id, sent: true };
}
