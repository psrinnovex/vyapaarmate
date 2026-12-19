import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { templateKind } from "@/server/notify/whatsapp";
import type { Grant } from "@/server/sync/visibility";

/**
 * The WhatsApp templates VyapaarMate sends in (docs/whatsapp.md), for the team console: their names
 * and words as submitted to Meta, whether WhatsApp is connected here, and how this week's messages
 * fared from WhatsApp's own receipts.
 */

export interface TemplateUse {
  name: string;
  category: "Utility" | "Marketing" | "Authentication";
  for: string;
  body: string;
  /** This week for updates and offers; the last day for sign-in codes (codes are kept a day). */
  counts: { sent: number; delivered: number; read: number; failed: number };
  period: "week" | "day";
}

export async function templatesInUse(grant: Grant) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
  const msgDriver = process.env.VM_MSG_DRIVER ?? "log";
  const otpDriver = process.env.VM_OTP_DRIVER ?? (process.env.NODE_ENV === "production" ? "whatsapp" : "log");
  const connected = msgDriver === "whatsapp" && Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN);
  // Messages WhatsApp accepted from us this week, by template, with how far each got.
  const rows = await query<{ kind: string | null; status: string | null; n: number }>(
    `SELECT r.data->>'kind' AS kind, r.data->>'status' AS status, count(*)::int AS n
       FROM vm.wa_message w JOIN vm.row r ON r.tbl = 'messages' AND r.id = w.message_id
      WHERE w.created_at > now() - interval '7 days'
      GROUP BY 1, 2`
  ).catch(() => []);
  const tally = (kind: "update" | "offer") => {
    const counts = { sent: 0, delivered: 0, read: 0, failed: 0 };
    for (const r of rows) {
      if (templateKind(r.kind ?? "") !== kind) continue;
      counts.sent += r.n;
      if (r.status === "DELIVERED" || r.status === "READ") counts.delivered += r.n;
      if (r.status === "READ") counts.read += r.n;
      if (r.status === "FAILED") counts.failed += r.n;
    }
    return counts;
  };
  const [codes] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.otp WHERE created_at > now() - interval '1 day' AND phone ~ '^[6-9][0-9]{9}$'");
  const templates: TemplateUse[] = [
    {
      name: process.env.VM_WA_UPDATE_TEMPLATE || "vyapaarmate_update",
      category: "Utility",
      for: "Order and booking updates, team invites, plan notices, replies to complaints",
      body: "Hello, here is an update from {{1}}.\n\n{{2}}\n\nSent through VyapaarMate.",
      counts: tally("update"),
      period: "week"
    },
    {
      name: process.env.VM_WA_OFFER_TEMPLATE || "vyapaarmate_offer",
      category: "Marketing",
      for: "Shops' offers and reminders, only to customers who agreed",
      body: "Hello, {{1}} has an offer for you.\n\n{{2}}\n\nReply STOP to stop offers from this shop.",
      counts: tally("offer"),
      period: "week"
    },
    {
      name: process.env.VM_WA_OTP_TEMPLATE || "vyapaarmate_code",
      category: "Authentication",
      for: "Sign-in codes",
      body: "{{1}} is your verification code. For your security, do not share this code.",
      counts: { sent: otpDriver === "whatsapp" ? (codes?.n ?? 0) : 0, delivered: 0, read: 0, failed: 0 },
      period: "day"
    }
  ];
  return {
    connected,
    /** Development: messages are written to the server's log instead of WhatsApp. */
    logOnly: msgDriver === "log",
    codesOnWhatsApp: otpDriver === "whatsapp",
    language: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en",
    templates
  };
}
