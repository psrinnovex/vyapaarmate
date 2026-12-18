/**
 * The company's legal facts, shared by the website (features/site/company.tsx) and the phone apps
 * (in-app legal pages). Set them before launch: NEXT_PUBLIC_* in Vercel for the website, the same names
 * with EXPO_PUBLIC_* in the EAS build for the apps. A fact that is not set is null, and the screens
 * leave it out instead of showing a blank.
 */
const fact = (...values: (string | undefined)[]) => values.map((v) => v?.trim()).find((v) => v) ?? null;

export const COMPANY = {
  legalName: "PSHR INNOVEX PRIVATE LIMITED",
  cin: fact(process.env.NEXT_PUBLIC_COMPANY_CIN, process.env.EXPO_PUBLIC_COMPANY_CIN),
  gstin: fact(process.env.NEXT_PUBLIC_COMPANY_GSTIN, process.env.EXPO_PUBLIC_COMPANY_GSTIN),
  office: fact(process.env.NEXT_PUBLIC_COMPANY_ADDRESS, process.env.EXPO_PUBLIC_COMPANY_ADDRESS),
  email: fact(process.env.NEXT_PUBLIC_COMPANY_EMAIL, process.env.EXPO_PUBLIC_COMPANY_EMAIL),
  phone: fact(process.env.NEXT_PUBLIC_COMPANY_PHONE, process.env.EXPO_PUBLIC_COMPANY_PHONE),
  grievanceName: fact(process.env.NEXT_PUBLIC_GRIEVANCE_NAME, process.env.EXPO_PUBLIC_GRIEVANCE_NAME),
  grievanceEmail: fact(process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL, process.env.EXPO_PUBLIC_GRIEVANCE_EMAIL),
  grievancePhone: fact(process.env.NEXT_PUBLIC_GRIEVANCE_PHONE, process.env.EXPO_PUBLIC_GRIEVANCE_PHONE),
  courtsCity: fact(process.env.NEXT_PUBLIC_COURTS_CITY, process.env.EXPO_PUBLIC_COURTS_CITY),
  /** The support line for shops (help pages), with its hours. */
  supportPhone: fact(process.env.NEXT_PUBLIC_SUPPORT_PHONE, process.env.EXPO_PUBLIC_SUPPORT_PHONE),
  /** The team on the about page: "Name: Role; Name: Role". */
  team: (fact(process.env.NEXT_PUBLIC_TEAM) ?? "")
    .split(";")
    .map((entry) => entry.split(":").map((part) => part.trim()))
    .filter(([name, role]) => name && role)
    .map(([name, role]) => ({ name, role })),
  /** When the legal drafts were last changed. Update it with the text. */
  legalUpdated: "18 December 2026",
} as const;

/** "Name, email, phone" for the grievance officer, from whatever is set. */
export const grievanceLine = (withPhone = true) =>
  [COMPANY.grievanceName, COMPANY.grievanceEmail, withPhone ? COMPANY.grievancePhone : null].filter(Boolean).join(", ") || null;

/** Where to write for privacy, accessibility and grievances: the officer, then the company. */
export const writeTo = () => COMPANY.grievanceEmail ?? COMPANY.email;

/** The courts sentence of the terms. */
export const courtsSentence = () =>
  COMPANY.courtsCity ? `Courts at ${COMPANY.courtsCity} have jurisdiction.` : "Courts where our registered office is have jurisdiction.";

/** The help pages' urgent line, or null when no support phone is set. */
export const urgentLine = () => (COMPANY.supportPhone ? `Urgent, like orders not ringing? Call ${COMPANY.supportPhone}, 7 am to 11 pm` : null);
