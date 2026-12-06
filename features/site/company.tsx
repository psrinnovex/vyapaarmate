/**
 * The company's legal facts, shown on the contact, about, complaints and legal pages and in the admin.
 * They come from the environment (set them in Vercel before launch). A fact that is not set is left off
 * public pages instead of being shown as a blank, and the admin shows it as "Not set".
 */
const fact = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export const COMPANY = {
  legalName: "PSHR INNOVEX PRIVATE LIMITED",
  cin: fact(process.env.NEXT_PUBLIC_COMPANY_CIN),
  gstin: fact(process.env.NEXT_PUBLIC_COMPANY_GSTIN),
  office: fact(process.env.NEXT_PUBLIC_COMPANY_ADDRESS),
  email: fact(process.env.NEXT_PUBLIC_COMPANY_EMAIL),
  phone: fact(process.env.NEXT_PUBLIC_COMPANY_PHONE),
  grievanceName: fact(process.env.NEXT_PUBLIC_GRIEVANCE_NAME),
  grievanceEmail: fact(process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL),
  grievancePhone: fact(process.env.NEXT_PUBLIC_GRIEVANCE_PHONE),
  courtsCity: fact(process.env.NEXT_PUBLIC_COURTS_CITY),
  /** When the legal drafts were last changed. Update it with the text. */
  legalUpdated: "1 December 2026",
} as const;

/** "Name, email, phone" for the grievance officer, from whatever is set. */
export const grievanceLine = (withPhone = true) =>
  [COMPANY.grievanceName, COMPANY.grievanceEmail, withPhone ? COMPANY.grievancePhone : null].filter(Boolean).join(", ") || null;

/** Where to write for privacy, accessibility and grievances: the officer, then the company. */
export const writeTo = () => COMPANY.grievanceEmail ?? COMPANY.email;

/** One label and value row. Public pages leave out a fact that is not set; the admin says so. */
export function FactRow({ k, v, admin }: { k: string; v: string | null; admin?: boolean }) {
  if (!v && !admin) return null;
  return (
    <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
      <span className="muted">{k}</span>
      <span style={{ textAlign: "right" }} className={v ? undefined : "muted"}>{v ?? "Not set"}</span>
    </p>
  );
}
