import type { WaKind } from "@/features/whatsapp-setup";
import { CODE_MINUTES } from "@/server/auth/code-minutes";

/**
 * The three templates VyapaarMate sends in (docs/whatsapp.md), word for word as they go to Meta when
 * an Admin connects WhatsApp in Settings. The update's last line says what the message is about: Meta
 * keeps a template in the cheaper Utility category only when it is plainly about the person's own
 * order, booking or account. Samples have no "#" or "%", which Meta's review can refuse.
 */

export const WA_LANGUAGE = "en";

export interface WaTemplateText {
  name: string;
  category: "UTILITY" | "MARKETING" | "AUTHENTICATION";
  /** The words as the customer reads them; Meta writes the sign-in code's own. */
  body: string;
  /** The template as Meta's API takes it, besides its name, category and language. */
  sends: Record<string, unknown>;
}

const withSamples = (text: string, samples: [string, string]) => ({ parameter_format: "POSITIONAL", components: [{ type: "BODY", text, example: { body_text: [samples] } }] });

const UPDATE = "Hello, here is an update from {{1}}.\n\n{{2}}\n\nThis message is about your order, booking or account on VyapaarMate.";
const OFFER = "Hello, {{1}} has an offer for you.\n\n{{2}}\n\nReply STOP to stop offers from this shop.";

export const WA_TEMPLATES: Record<WaKind, WaTemplateText> = {
  update: { name: "vyapaarmate_update", category: "UTILITY", body: UPDATE, sends: withSamples(UPDATE, ["Sri Sai Tiffins", "We got order 12. It will be ready in about 15 minutes."]) },
  offer: { name: "vyapaarmate_offer", category: "MARKETING", body: OFFER, sends: withSamples(OFFER, ["Sri Sai Tiffins", "Save ₹30 on orders over ₹200 before 10 am on Saturday. Use code SAT30."]) },
  code: {
    name: "vyapaarmate_code",
    category: "AUTHENTICATION",
    body: `{{1}} is your verification code. For your security, do not share this code.\n\nThis code expires in ${CODE_MINUTES} minutes.`,
    sends: {
      // A code that comes after it has expired is no use, so WhatsApp stops trying then.
      message_send_ttl_seconds: CODE_MINUTES * 60,
      components: [
        { type: "BODY", add_security_recommendation: true },
        { type: "FOOTER", code_expiration_minutes: CODE_MINUTES },
        { type: "BUTTONS", buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }] }
      ]
    }
  }
};
