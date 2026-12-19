/**
 * The public forms that reach the VyapaarMate team: Raise a complaint (W18) and Report this
 * listing (W23). The server (server/intake.ts) turns each into a ticket in the platform's log,
 * which only the team sees. Shared so the form and the server agree on the choices.
 */

export const COMPLAINT_ABOUT = ["An order", "A booking", "A shop", "A payment", "Your data", "Something else"] as const;
export type ComplaintAbout = (typeof COMPLAINT_ABOUT)[number];

export const LISTING_PROBLEMS = ["Wrong veg or non-veg mark", "Misleading price or photo", "Not allowed to be sold", "Shop doesn't exist or is closed", "Something else"] as const;
export type ListingProblem = (typeof LISTING_PROBLEMS)[number];

/** Reports the team checks within 3 hours: food marked wrongly and things that can't be sold. */
export const SERIOUS_PROBLEMS: readonly ListingProblem[] = ["Wrong veg or non-veg mark", "Not allowed to be sold"];

/** The subject a complaint gets in the team's inbox. */
export function complaintSubject(about: ComplaintAbout, order: string) {
  const what = about === "Something else" ? "Complaint" : `Complaint about ${about.toLowerCase()}`;
  const said = order.replace(/\s+/g, " ").trim();
  return (said ? `${what}: ${said}` : what).slice(0, 80);
}

/**
 * Legal clocks for a complaint (Consumer Protection (E-Commerce) Rules 2020 and the IT Rules 2021,
 * as the complaints page promises): acknowledged within 24 hours, resolved within 15 days.
 */
export const ACK_WITHIN_MS = 24 * 3_600_000;
export const RESOLVE_WITHIN_MS = 15 * 24 * 3_600_000;
/** A serious listing report is checked within 3 hours, any other within 2 days. */
export const SERIOUS_CHECK_MS = 3 * 3_600_000;
export const REPORT_CHECK_MS = 48 * 3_600_000;
