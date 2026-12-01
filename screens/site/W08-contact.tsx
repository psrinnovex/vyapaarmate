import Link from "next/link";
import { SitePage } from "@/ui/vm";
import { ContactForm } from "./parts/forms";

/** W08 Contact */
export default function ScreenW08Contact() {
  return (
    <SitePage><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "64px 24px 96px"}}><div style={{display: "flex", flexWrap: "wrap", gap: "56px"}}><div style={{flex: "1 1 520px", maxWidth: "620px", minWidth: "0"}}><h1 className="d" style={{fontSize: "clamp(40px, 7vw, 64px)", marginTop: "0px"}}>Talk to us</h1><p style={{fontSize: "19px", marginTop: "14px"}}>Shop owners, partners, press. We reply within one working day.</p><ContactForm /></div><div style={{flex: "1 1 320px", minWidth: "0"}}><div className="panel" style={{padding: "24px"}}><p className="d" style={{fontSize: "24px"}}>PSHR INNOVEX PRIVATE LIMITED</p><div style={{marginTop: "12px", fontSize: "15px"}}><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Registered office</span><span style={{textAlign: "right"}}>[address]</span></p><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">CIN</span><span style={{textAlign: "right"}}>[number]</span></p><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Email</span><span style={{textAlign: "right"}}>hello@[domain]</span></p><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Phone</span><span style={{textAlign: "right"}}>+91 [number], 10 am to 6 pm</span></p><p style={{display: "flex", justifyContent: "space-between", gap: "12px", padding: "5px 0"}}><span className="muted">Grievance officer</span><span style={{textAlign: "right"}}>[name], [email]</span></p></div></div><p className="muted" style={{fontSize: "15px", marginTop: "14px"}}>Problem with an order?{" "}<Link style={{fontWeight: "600"}} href="/complaints">Raise a complaint</Link>{" "}to get a ticket number.</p></div></div></div></section></SitePage>
  );
}

