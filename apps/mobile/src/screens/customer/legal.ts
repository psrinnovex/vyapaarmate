/**
 * The legal pages inside the app (W21), word for word from the website's W14 privacy, W15 terms,
 * W17 refunds and W18 complaints. Drafts for the lawyer's review. Company facts come from
 * features/company.ts (EXPO_PUBLIC_* settings); a fact that is not set is left out.
 */
import { COMPANY, courtsSentence, writeTo } from "@shared/company";
export type LegalDoc = "privacy" | "terms" | "refunds" | "complaints";

export interface LegalPage {
  title: string;
  lead: string;
  updated?: string;
  sections: { heading: string; body: string; list?: string[]; after?: string }[];
  /** Label and value rows (the grievance officer). */
  facts?: { title: string; rows: [string, string][] };
  note?: string;
}

const UPDATED = `Last updated ${COMPANY.legalUpdated}. Version for review, to be checked by a lawyer before launch.`;

export const LEGAL: Record<LegalDoc, LegalPage> = {
  privacy: {
    title: "Privacy notice",
    lead: "What VyapaarMate keeps about you, why, and how to use your rights under the Digital Personal Data Protection Act, 2023.",
    updated: UPDATED,
    sections: [
      { heading: "Who we are", body: `PSHR INNOVEX PRIVATE LIMITED runs VyapaarMate. ${writeTo() ? `Contact our grievance officer at ${writeTo()}.` : "Contact our grievance officer from Complaints below."}` },
      {
        heading: "What we collect",
        body: "",
        list: ["Your name and phone number, and email if you give it", "Orders, bookings and receipts from the shops you use", "Consent choices and when you made them", "Device and sign-in details to keep your account safe"],
        after: "We never collect UPI PINs, card numbers or health details.",
      },
      { heading: "Why we use it", body: "To place and track your orders, send updates you agreed to, keep receipts, prevent fraud and meet legal duties." },
      { heading: "Shops and us", body: "For your orders, each shop decides what it needs and we process it for them. For your VyapaarMate account, we decide." },
      { heading: "Your rights", body: `Ask for a summary of your data, correct it, delete it, or name someone to act for you. Use the app${writeTo() ? ` or write to ${writeTo()}` : ""}.` },
      { heading: "Withdrawing consent", body: "Turn off updates or offers for any shop in Privacy and consent. It takes effect from the next message." },
      { heading: "Complaints", body: "Write to our grievance officer. If you're not satisfied, you can go to the Data Protection Board of India." },
    ],
  },
  terms: {
    title: "Terms of service",
    lead: "The rules for using VyapaarMate as a customer or as a shop.",
    updated: UPDATED,
    sections: [
      { heading: "Who these terms are with", body: "PSHR INNOVEX PRIVATE LIMITED, India. Shops sell to you directly; we provide the software." },
      { heading: "Using VyapaarMate", body: "You must be 18 or older to make an account, give true details, and not misuse the service." },
      { heading: "Orders and payments", body: "Prices and items are set by the shop. You pay the shop directly by UPI, through the shop's own payment account, or at the counter." },
      { heading: "Cancellations", body: "You can cancel an order until the shop accepts it. Bookings follow each shop's rule, shown before you book." },
      { heading: "What we're not responsible for", body: "The food, service or care a shop provides. We help you raise a complaint and follow it up." },
      { heading: "Ending your account", body: "Delete it any time from the app or the website." },
      { heading: "Disputes", body: `Indian law applies. ${courtsSentence()}` },
    ],
  },
  refunds: {
    title: "Refunds and cancellations",
    lead: "Who refunds you, how, and how long it usually takes.",
    updated: UPDATED,
    sections: [
      { heading: "Who refunds", body: "The shop, because your money went to the shop. We make sure you're told on WhatsApp and in the app." },
      { heading: "When you can cancel", body: "Orders: until the shop accepts. Bookings: up to the time the shop shows before you book. Clinics: before your token is called." },
      { heading: "How the money comes back", body: "UPI payments go back to the same UPI account. Card or netbanking through a shop's Cashfree account goes back to the card or bank; banks can take a few working days." },
      { heading: "If something goes wrong", body: "Use Report a problem on the order, or raise a complaint. We acknowledge within 48 hours." },
    ],
  },
  complaints: {
    title: "Complaints and grievance officer",
    lead: "About an order, a shop, a payment or your data. We acknowledge within 48 hours and aim to resolve within 7 days.",
    sections: [{ heading: "Raise a complaint", body: "About an order: open it from Your orders and use Report a problem; you get a ticket number at once. Anything else: write to the grievance officer below or chat with support in Help." }],
    facts: {
      title: "Grievance officer",
      rows: ([["Name", COMPANY.grievanceName], ["Email", COMPANY.grievanceEmail], ["Phone", COMPANY.grievancePhone], ["Address", COMPANY.office]] as [string, string | null][]).filter((row): row is [string, string] => row[1] !== null),
    },
    note: "Not happy with our answer? Contact the National Consumer Helpline: 1915, or consumerhelpline.gov.in. For data complaints, the Data Protection Board of India.",
  },
};

export const isLegalDoc = (value: string | undefined): value is LegalDoc => value === "privacy" || value === "terms" || value === "refunds" || value === "complaints";
