import { templateSends, templateWords, type WaKind } from "@/features/whatsapp-setup";
import { query } from "@/server/db";
import { codeRoutes } from "@/server/notify/senders";
import { templateKind } from "@/server/notify/whatsapp";
import { savedWhatsApp, whatsAppSender, whatsAppStatus, whatsAppTemplate } from "@/server/notify/whatsapp-settings";
import { WA_LANGUAGE, WA_TEMPLATES } from "@/server/notify/whatsapp-templates";
import { loadPlatform } from "@/server/platform";
import type { Grant } from "@/server/sync/visibility";
import { requireTeamSees } from "./roles";

/**
 * The WhatsApp templates VyapaarMate sends in (docs/whatsapp.md), for the team console: their names
 * and words as submitted to Meta, what Meta last said about each, and how this week's messages fared
 * from WhatsApp's own receipts.
 */

export interface TemplateUse {
  name: string;
  category: "Utility" | "Marketing" | "Authentication";
  for: string;
  body: string;
  status: { text: string; tone: "ok" | "wait" | "bad" | "new" };
  /** This week for updates and offers; the last day for sign-in codes (codes are kept a day). */
  counts: { sent: number; delivered: number; read: number; failed: number };
  period: "week" | "day";
}

const CATEGORY = { UTILITY: "Utility", MARKETING: "Marketing", AUTHENTICATION: "Authentication" } as const;

const FOR: Record<WaKind, string> = {
  update: "Order and booking updates, team invites, plan notices, replies to complaints",
  offer: "Shops' offers and reminders, only to customers who agreed",
  code: "Sign-in codes"
};

export async function templatesInUse(grant: Grant) {
  requireTeamSees(grant, "system.see");
  await loadPlatform({ fresh: true });
  const saved = savedWhatsApp();
  const known = whatsAppStatus()?.templates ?? {};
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
  const codesGo = whatsAppSender() !== null && (saved ? saved.codes : codeRoutes().phone);
  const logged = !saved && (process.env.VM_MSG_DRIVER ?? "log") === "log";

  const status = (kind: WaKind, counts: TemplateUse["counts"]): TemplateUse["status"] => {
    if (!saved && !whatsAppSender()) return logged && process.env.NODE_ENV !== "production" ? { text: "Testing, written to the log", tone: "new" } : { text: "WhatsApp not connected", tone: "wait" };
    // Connected in Settings: Meta says whether it may be used.
    if (saved && !templateSends(known[kind])) return templateWords(known[kind], kind === "code" && saved.codes && whatsAppStatus()?.codeRefused !== undefined);
    if (saved && !whatsAppSender()) return { text: "Approved, the number isn't ready", tone: "wait" };
    if (kind === "code") return codesGo ? { text: "Sending codes", tone: "ok" } : { text: "Approved, codes go by email", tone: "new" };
    return counts.failed > counts.delivered ? { text: "Failing, check in Meta", tone: "bad" } : { text: "Sending", tone: "ok" };
  };

  const entry = (kind: WaKind, counts: TemplateUse["counts"], period: TemplateUse["period"]): TemplateUse => ({
    name: whatsAppTemplate(kind)?.name ?? WA_TEMPLATES[kind].name,
    // Meta may have moved it to another category than the one it was sent in as.
    category: CATEGORY[(known[kind]?.category as keyof typeof CATEGORY) ?? ""] ?? CATEGORY[WA_TEMPLATES[kind].category],
    for: FOR[kind],
    body: WA_TEMPLATES[kind].body,
    status: status(kind, counts),
    counts,
    period
  });
  return {
    language: whatsAppTemplate("update")?.language ?? WA_LANGUAGE,
    templates: [
      entry("update", tally("update"), "week"),
      entry("offer", tally("offer"), "week"),
      entry("code", { sent: codesGo ? (codes?.n ?? 0) : 0, delivered: 0, read: 0, failed: 0 }, "day")
    ]
  };
}
