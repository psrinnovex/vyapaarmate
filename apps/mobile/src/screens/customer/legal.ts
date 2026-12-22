/**
 * The legal pages inside the app (W21). Privacy, terms and refunds are word for word the website's
 * (features/legal.ts, shared); the complaints page adds the grievance officer's details. Company facts
 * come from features/company.ts as the team set them; a fact that is not set is left out.
 */
import { COMPANY } from "@shared/company";
import { COMPLAINT_TIMES, legalText, type LegalDoc as SharedDoc } from "@shared/legal";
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

/** A shared legal text in this screen's shape: paragraphs joined, the list between them. */
function page(doc: SharedDoc): LegalPage {
  const text = legalText(doc);
  return {
    title: text.title,
    lead: text.lead,
    updated: `Last updated ${COMPANY.legalUpdated}`,
    sections: text.sections.map((s) => ({ heading: s.heading, body: s.paras.join("\n\n"), list: s.list?.length ? s.list : undefined, after: s.after?.join("\n\n") })),
  };
}

export const COMPLAINTS_TITLE = "Complaints and grievance officer";

/** One page, written when it is opened, so the company details are today's. */
export function legalPage(doc: LegalDoc): LegalPage {
  if (doc !== "complaints") return page(doc);
  return {
    title: COMPLAINTS_TITLE,
    lead: `About an order, a shop, a payment, something shared on VyapaarMate or your data. ${COMPLAINT_TIMES}.`,
    sections: [{ heading: "Raise a complaint", body: "About an order: open it from Your orders and use Report a problem; you get a ticket number at once. Anything else: write to the grievance officer below or chat with support in Help." }],
    facts: {
      title: "Grievance officer",
      rows: ([["Name", COMPANY.grievanceName], ["Email", COMPANY.grievanceEmail], ["Phone", COMPANY.grievancePhone], ["Address", COMPANY.office]] as [string, string | null][]).filter((row): row is [string, string] => row[1] !== null),
    },
    note: "Not happy with our answer? Contact the National Consumer Helpline: 1915, or consumerhelpline.gov.in. For data complaints, the Data Protection Board of India.",
  };
}

export const isLegalDoc = (value: string | undefined): value is LegalDoc => value === "privacy" || value === "terms" || value === "refunds" || value === "complaints";
