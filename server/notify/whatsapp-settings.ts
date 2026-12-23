import { templateSends, type WaKind, type WhatsAppStatus } from "@/features/whatsapp-setup";
import { unseal } from "@/server/secrets";
import { WA_LANGUAGE, WA_TEMPLATES } from "./whatsapp-templates";

/**
 * VyapaarMate's WhatsApp number and the keys to it. An Admin connects it in the team console
 * (Settings, ./whatsapp-setup); while nothing is saved there, the environment decides
 * (WHATSAPP_..., docs/whatsapp.md). server/platform.ts loads the saved copy before each request, so
 * the readers below stay simple lookups.
 */

/** As saved in vm.platform_setting ('whatsapp'): the two ids are not secret, the rest is sealed (server/secrets.ts). */
export interface SavedWhatsApp {
  appId: string;
  /** Meta's WhatsApp Business Account, which it now also calls the messaging account. */
  wabaId: string;
  /** The number messages go from, by Meta's id; null until it is known. */
  phoneId: string | null;
  secret: string;
  token: string;
  /** What Meta must say when it first calls our webhook. */
  verify: string;
  /** The number's two-step PIN, needed to register it again. */
  pin: string | null;
  /** Sign-in codes go on WhatsApp once Meta approves their template. */
  codes: boolean;
}

export const WA_SEALED = { secret: "platform:whatsapp-secret", token: "platform:whatsapp-token", verify: "platform:whatsapp-verify", pin: "platform:whatsapp-pin" } as const;

/** The same, with its keys opened. Never sent to a screen or kept anywhere else. */
export type WhatsAppConnection = SavedWhatsApp;

interface Loaded {
  connection: WhatsAppConnection | null;
  status: WhatsAppStatus | null;
  /** The saved row the connection was opened from, so it is opened once. */
  from: string;
}

const shared = globalThis as { __vmWhatsApp?: Loaded };
const loaded = () => shared.__vmWhatsApp ?? { connection: null, status: null, from: "" };

export function openWhatsApp(saved: SavedWhatsApp): WhatsAppConnection {
  return {
    ...saved,
    secret: unseal(saved.secret, WA_SEALED.secret),
    token: unseal(saved.token, WA_SEALED.token),
    verify: unseal(saved.verify, WA_SEALED.verify),
    pin: saved.pin ? unseal(saved.pin, WA_SEALED.pin) : null
  };
}

/** Takes the rows server/platform.ts read. Keys that don't open are left out, and the environment's are used. */
export function applyWhatsApp(saved: SavedWhatsApp | null, status: WhatsAppStatus | null) {
  const from = saved ? JSON.stringify(saved) : "";
  let connection = loaded().from === from ? loaded().connection : null;
  if (saved && !connection) {
    try {
      connection = openWhatsApp(saved);
    } catch {
      console.error("[whatsapp] the keys saved in Settings don't open with VM_SECRETS_KEY");
    }
  }
  shared.__vmWhatsApp = { connection, status: connection ? status : null, from: connection ? from : "" };
}

/** What an Admin connected in Settings, or null while the environment decides. */
export const savedWhatsApp = () => loaded().connection;
export const whatsAppStatus = () => loaded().status;

const env = (name: string) => process.env[name]?.trim() || null;

/** The number and token to send with. */
export interface WhatsAppSender {
  phoneId: string;
  token: string;
}

/** The connected number, when Meta lets it send; null when it isn't ready. */
function savedSender(): WhatsAppSender | null {
  const { connection, status } = loaded();
  if (!connection?.phoneId || !status?.number?.on || status.sending === "BLOCKED") return null;
  return { phoneId: connection.phoneId, token: connection.token };
}

function envSender(): WhatsAppSender | null {
  const phoneId = env("WHATSAPP_PHONE_NUMBER_ID");
  const token = env("WHATSAPP_ACCESS_TOKEN");
  return phoneId && token ? { phoneId, token } : null;
}

export const whatsAppSender = () => (savedWhatsApp() ? savedSender() : envSender());

const ENV_NAMES: Record<WaKind, string> = { update: "VM_WA_UPDATE_TEMPLATE", offer: "VM_WA_OFFER_TEMPLATE", code: "VM_WA_OTP_TEMPLATE" };

/** The template to send this kind in, or null while Meta hasn't approved it. */
export function whatsAppTemplate(kind: WaKind): { name: string; language: string } | null {
  if (savedWhatsApp()) return templateSends(whatsAppStatus()?.templates[kind]) ? { name: WA_TEMPLATES[kind].name, language: WA_LANGUAGE } : null;
  // The code template is always in English, as Meta writes its words.
  return { name: env(ENV_NAMES[kind]) ?? WA_TEMPLATES[kind].name, language: (kind !== "code" && env("WHATSAPP_TEMPLATE_LANGUAGE")) || WA_LANGUAGE };
}

/** What Meta signs its webhook calls with, and the token it shows when it first connects the webhook. */
export function whatsAppWebhookKeys() {
  const saved = savedWhatsApp();
  return saved ? { secret: saved.secret, verify: saved.verify } : { secret: env("WHATSAPP_APP_SECRET") ?? "", verify: env("WHATSAPP_WEBHOOK_VERIFY_TOKEN") ?? "" };
}

/** Whose webhook events are ours: only our number's messages, and only our account's notices. */
export function whatsAppIds(): { phoneId: string | null; wabaId: string | null } {
  const saved = savedWhatsApp();
  // Connected but no number chosen yet: no message is ours.
  return saved ? { phoneId: saved.phoneId ?? "none", wabaId: saved.wabaId } : { phoneId: env("WHATSAPP_PHONE_NUMBER_ID"), wabaId: null };
}
