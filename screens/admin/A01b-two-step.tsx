import { Screen } from "@/ui/vm";
import { TwoStepForm } from "./parts/sign-in";

/** A01 Second step: authenticator code */
export default function ScreenA01BTwoStep() {
  return (
    <Screen><div className="vm night" style={{width: "100%", minHeight: "900px", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px"}}><div style={{width: "100%", maxWidth: "440px", background: "#fff", color: "#000", borderRadius: "24px", padding: "36px"}}><span style={{display: "flex", alignItems: "center", gap: "10px"}}><img src="/brand/mark-on-light.webp" alt="" style={{width: "32px", height: "32px"}} /><span className="d" style={{fontSize: "20px"}}>VyapaarMate team</span></span><TwoStepForm /><div className="panel" style={{padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5"}}>SMS codes are not allowed for team accounts</div></div></div></Screen>
  );
}

export const title = "Second step: authenticator code";
