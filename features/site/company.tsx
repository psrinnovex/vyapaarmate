/**
 * The company's legal facts on the website (shared with the apps in features/company.ts). A fact that is
 * not set is left off public pages instead of being shown as a blank, and the admin shows it as "Not set".
 */
import { COMPANY, grievanceLine, writeTo } from "@/features/company";

export { COMPANY, grievanceLine, writeTo };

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
