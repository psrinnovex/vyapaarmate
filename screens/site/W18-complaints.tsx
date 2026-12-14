import { SitePage } from "@/ui/vm";
import { ComplaintForm } from "./parts/forms";
import { COMPANY, FactRow, grievanceLine } from "@/features/site/company";

/** W18 Complaints (new) */
export default function ScreenW18Complaints() {
  return (
    <SitePage><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "64px 24px 96px"}}><div style={{display: "flex", flexWrap: "wrap", gap: "56px"}}><div style={{flex: "1 1 520px", maxWidth: "640px", minWidth: "0"}}><h1 className="d" style={{fontSize: "clamp(40px, 7vw, 60px)", marginTop: "0px"}}>Raise a complaint</h1><p style={{fontSize: "19px", marginTop: "14px"}}>About an order, a shop, a payment, something shared on VyapaarMate or your data. You get a ticket number now. We reply within 24 hours and resolve within 15 days at most.</p><ComplaintForm /></div><div style={{flex: "1 1 320px", minWidth: "0"}}>{(grievanceLine() || COMPANY.office) && <div className="panel" style={{padding: "24px"}}><p className="d" style={{fontSize: "22px"}}>Grievance officer</p><div style={{marginTop: "10px", fontSize: "15px"}}><FactRow k="Name" v={COMPANY.grievanceName} /><FactRow k="Email" v={COMPANY.grievanceEmail} /><FactRow k="Phone" v={COMPANY.grievancePhone} /><FactRow k="Address" v={COMPANY.office} /></div></div>}<p style={{fontSize: "15px", marginTop: grievanceLine() || COMPANY.office ? "16px" : "0px"}}>Not happy with our answer? Contact the National Consumer Helpline: 1915, or consumerhelpline.gov.in. For data complaints, the Data Protection Board of India.</p></div></div></div></section></SitePage>
  );
}

