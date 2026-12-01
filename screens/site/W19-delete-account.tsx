import { SitePage } from "@/ui/vm";
import { DeleteAccount } from "./parts/forms";

/** W19 Delete your account */
export default function ScreenW19DeleteAccount() {
  return (
    <SitePage><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "64px 24px 96px"}}><div style={{maxWidth: "560px", margin: "0 auto"}}><h1 className="d" style={{fontSize: "clamp(36px, 6vw, 52px)", marginTop: "0px"}}>Delete your VyapaarMate account</h1><p style={{fontSize: "18px", marginTop: "12px"}}>For customers and shop owners, without installing the app.</p><DeleteAccount /><p className="muted" style={{fontSize: "14px", marginTop: "14px"}}>Shops keep bills for your past orders as long as tax law requires, without your login.</p></div></div></section></SitePage>
  );
}

