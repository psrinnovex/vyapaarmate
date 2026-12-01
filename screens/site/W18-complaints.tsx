import { SitePage } from "@/ui/vm";
import { ComplaintForm } from "./parts/forms";

/** W18 Complaints (new) */
export default function ScreenW18Complaints() {
  return (
    <SitePage><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "64px 24px 96px"}}><div style={{display: "flex", flexWrap: "wrap", gap: "56px"}}><div style={{flex: "1 1 520px", maxWidth: "640px", minWidth: "0"}}><h1 className="d" style={{fontSize: "clamp(40px, 7vw, 60px)", marginTop: "0px"}}>Raise a complaint</h1><p style={{fontSize: "19px", marginTop: "14px"}}>About an order, a shop, a payment or your data. You get a ticket number now. We acknowledge within 48 hours and aim to resolve within 7 days.</p><ComplaintForm /></div><div style={{flex: "1 1 320px", minWidth: "0"}}><div className="panel" style={{padding: "24px"}}><p className="d" style={{fontSize: "22px"}}>Grievance officer</p><div style={{marginTop: "10px", fontSize: "15px"}}><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Name</span><span style={{textAlign: "right"}}>[name]</span></p><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Email</span><span style={{textAlign: "right"}}>[email]</span></p><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Phone</span><span style={{textAlign: "right"}}>[number]</span></p><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Address</span><span style={{textAlign: "right"}}>[registered office]</span></p></div></div><p style={{fontSize: "15px", marginTop: "16px"}}>Not happy with our answer? Contact the National Consumer Helpline: 1915, or consumerhelpline.gov.in. For data complaints, the Data Protection Board of India.</p></div></div></div></section></SitePage>
  );
}

