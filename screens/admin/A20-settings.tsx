import { ConsoleMain } from "@/ui/vm";
import { FeatureSwitches } from "./parts/ops";
import { SetupFacts } from "./parts/settings";
import { COMPANY, FactRow, grievanceLine } from "@/features/site/company";
import { FOUNDING, FOUNDING_PRO_MONTHLY, LIMITS, PLAN_NAMES, planPrice, rupees, type PlanId } from "@/features/billing/plans";

const count = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-IN") : "Unlimited");
const PLANS: PlanId[] = ["free", "growth", "pro"];

/** A20 Settings */
export default function ScreenA20Settings() {
  return (
    <ConsoleMain admin style={{padding: "20px 24px 32px"}}><div style={{display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center"}}><h1 className="d" style={{fontSize: "32px", flex: "1"}}>Settings</h1></div><div style={{display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px"}}><section style={{flex: "1 1 360px", minWidth: "0"}}><p className="d" style={{fontSize: "22px"}}>Payments and messages</p><SetupFacts /><p className="d" style={{fontSize: "22px", marginTop: "20px"}}>Feature switches</p><FeatureSwitches /></section><section style={{flex: "1 1 360px", minWidth: "0"}}><p className="d" style={{fontSize: "22px"}}>Plans and prices</p><div style={{overflowX: "auto", marginTop: "8px"}}><table className="tbl" style={{minWidth: "480px"}}><thead><tr><th>Plan</th><th style={{textAlign: "right"}}>Monthly</th><th style={{textAlign: "right"}}>Yearly</th><th style={{textAlign: "right"}}>Orders a month</th><th style={{textAlign: "right"}}>Mitra questions</th></tr></thead><tbody>{PLANS.map((plan) => (<tr key={plan}><td>{PLAN_NAMES[plan]}</td><td style={{textAlign: "right"}}>{plan === "free" ? "₹0" : rupees(planPrice(plan, "month"))}</td><td style={{textAlign: "right"}}>{plan === "free" ? "₹0" : rupees(planPrice(plan, "year"))}</td><td style={{textAlign: "right"}}>{count(LIMITS[plan].ordersPerMonth)}</td><td style={{textAlign: "right"}}>{count(LIMITS[plan].mitraQuestions)}</td></tr>))}</tbody></table></div><p className="muted" style={{fontSize: "13px", marginTop: "8px"}}>Prices are before 18% GST and a year costs ten months; Founding {FOUNDING.seats} shops get Pro free for {FOUNDING.months} months, then {rupees(FOUNDING_PRO_MONTHLY)} a month locked for {FOUNDING.lockMonths} months</p><p className="d" style={{fontSize: "22px", marginTop: "20px"}}>Company details on bills and pages</p><div style={{marginTop: "8px", fontSize: "15px"}}><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0"}}><span className="muted">Legal name</span><span style={{textAlign: "right"}}>{COMPANY.legalName}</span></p><FactRow admin k="CIN" v={COMPANY.cin} /><FactRow admin k="GSTIN" v={COMPANY.gstin} /><FactRow admin k="Grievance officer" v={grievanceLine(false)} /></div></section></div></ConsoleMain>
  );
}

export const title = "Settings";
