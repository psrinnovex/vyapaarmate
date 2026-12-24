/**
 * VyapaarMate's one WhatsApp number, as the team console shows it (Settings and Templates): what Meta
 * last said about the number, its webhook and the three templates, and the words for each state.
 * Nothing secret is here; the keys stay on the server (server/notify/whatsapp-settings.ts).
 */

/** The templates messages go out in: order updates and notices, shops' offers, sign-in codes. */
export const WA_KINDS = ["update", "offer", "code"] as const;
export type WaKind = (typeof WA_KINDS)[number];

export const WA_KIND_NAME: Record<WaKind, string> = { update: "Order updates", offer: "Offers", code: "Sign-in codes" };

export interface WaTemplateState {
  /** Meta's own word: APPROVED, PENDING, REJECTED, PAUSED, DISABLED and so on. */
  status: string;
  category: string | null;
  /** Meta's reason when it rejected the template. */
  reason: string | null;
}

export interface WhatsAppStatus {
  checkedAt: number;
  /** When the access token ends; null when it has no end. */
  tokenEnds: number | null;
  /** The account's own numbers, to choose from. */
  numbers: { id: string; number: string; name: string }[];
  /** The number messages go from; `on` once it is registered for sending. */
  number: { number: string; name: string; on: boolean; quality: string | null } | null;
  /** The number already has a two-step PIN that only its owner knows. */
  needsPin: boolean;
  /** Receipts, replies and STOP reach us. */
  webhook: boolean;
  templates: Partial<Record<WaKind, WaTemplateState>>;
  /** The daily limit when Meta last refused the sign-in code template. It goes again by itself once the limit is higher. */
  codeRefused?: number;
  /** Whether messages can go at all, in Meta's words: AVAILABLE, LIMITED or BLOCKED. */
  sending: string | null;
  /** How many people we may write to first in a day; Meta raises it with use and once the business is verified. */
  limit: number | null;
  /** What is in the way, by part, in plain words. */
  problems: Partial<Record<"keys" | "number" | "webhook" | "templates" | "sending", string>>;
  test?: WhatsAppTest;
}

/** The last test message an Admin sent, followed by WhatsApp's own receipts. */
export interface WhatsAppTest {
  wamid: string;
  /** The last four digits of the number it went to. */
  to: string;
  at: number;
  status: "sent" | "delivered" | "read" | "failed";
  code?: number;
}

/** A template Meta lets us send in. */
export const templateSends = (state: WaTemplateState | undefined) => state?.status === "APPROVED" || state?.status === "FLAGGED";

/** Meta is still deciding, so the answer will change by itself. */
export const templateWaits = (state: WaTemplateState | undefined) => state?.status === "PENDING" || state?.status === "IN_APPEAL";

/** Why WhatsApp didn't deliver a message, from Meta's error code. */
export function failWords(code: number | undefined) {
  switch (code) {
    case 131026:
      return "That number isn't on WhatsApp, or its WhatsApp is out of date";
    case 131042:
      return "Meta needs a working payment method. Add one in Business settings, WhatsApp accounts";
    case 368:
    case 131031:
      return "Meta has restricted the account. Open WhatsApp Manager to see why";
    case 132001:
    case 132015:
    case 132016:
      return "Meta doesn't let the template go. Open WhatsApp Manager, Message templates";
    default:
      return code ? `WhatsApp refused it with error ${code}` : "WhatsApp didn't deliver it";
  }
}

const REASONS: Record<string, string> = {
  ABUSIVE_CONTENT: "Meta reads the words as abusive",
  INVALID_FORMAT: "Meta didn't accept its format",
  PROMOTIONAL: "Meta reads it as an offer",
  TAG_CONTENT_MISMATCH: "the words don't match the category",
  INCORRECT_CATEGORY: "the words don't match the category",
  SCAM: "Meta reads the words as a scam"
};

/** `refused`: Meta didn't take the template from this account, and it goes again by itself (codeRefused above). */
export function templateWords(state: WaTemplateState | undefined, refused = false): { text: string; tone: "ok" | "wait" | "bad" } {
  switch (state?.status) {
    case undefined:
      if (refused) return { text: "Refused by Meta for now, sent again by itself when the daily limit rises", tone: "wait" };
      return { text: "Not sent to Meta yet", tone: "wait" };
    case "APPROVED":
      return { text: "Approved", tone: "ok" };
    case "FLAGGED":
      return { text: "Approved, but customers are complaining", tone: "wait" };
    case "PENDING":
      return { text: "Waiting for Meta, usually within a day", tone: "wait" };
    case "IN_APPEAL":
      return { text: "Meta is looking at it again", tone: "wait" };
    case "REJECTED":
      return { text: state.reason ? `Rejected, ${REASONS[state.reason] ?? "see WhatsApp Manager for the reason"}` : "Rejected, see WhatsApp Manager for the reason", tone: "bad" };
    case "PAUSED":
      return { text: "Paused by Meta after complaints", tone: "bad" };
    case "DISABLED":
      return { text: "Switched off by Meta after complaints", tone: "bad" };
    case "ARCHIVED":
      return { text: "Archived by Meta, bring it back in WhatsApp Manager", tone: "bad" };
    default:
      return { text: "Not usable, see WhatsApp Manager", tone: "bad" };
  }
}
