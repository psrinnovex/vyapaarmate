import { Screen } from "@/ui/vm";
import { LostAccess } from "./parts/sign-in";

/** A23 Lost access */
export default function ScreenA23LostAccess() {
  return (
    <Screen><div className="vm night" style={{width: "100%", minHeight: "900px", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px"}}><div style={{width: "100%", maxWidth: "440px", background: "#fff", color: "#000", borderRadius: "24px", padding: "36px"}}><span style={{display: "flex", alignItems: "center", gap: "10px"}}><img src="/brand/mark-on-light.webp" alt="" style={{width: "32px", height: "32px"}} /><span className="d" style={{fontSize: "20px"}}>VyapaarMate team</span></span><h1 className="d" style={{fontSize: "32px", marginTop: "24px"}}>Can&apos;t sign in?</h1><p style={{fontWeight: "700", marginTop: "18px"}}>Forgot your password</p><p className="muted" style={{fontSize: "14px", marginTop: "4px"}}>We email a reset link to your work address. You still need your authenticator code after.</p><LostAccess /><div className="panel" style={{padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5"}}>No recovery codes left? Another admin resets your second step after a video call. Both of you get an email, and it shows in the audit log.</div></div></div></Screen>
  );
}

export const title = "Lost access";
