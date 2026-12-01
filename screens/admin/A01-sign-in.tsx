import Link from "next/link";
import { Screen } from "@/ui/vm";
import { SignInForm } from "./parts/sign-in";

/** A01 Sign in */
export default function ScreenA01SignIn() {
  return (
    <Screen><div className="vm night" style={{width: "100%", minHeight: "900px", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px"}}><div style={{width: "100%", maxWidth: "440px", background: "#fff", color: "#000", borderRadius: "24px", padding: "36px"}}><span style={{display: "flex", alignItems: "center", gap: "10px"}}><img src="/brand/mark-on-light.webp" alt="" style={{width: "32px", height: "32px"}} /><span className="d" style={{fontSize: "20px"}}>VyapaarMate team</span></span><h1 className="d" style={{fontSize: "36px", marginTop: "24px"}}>Team sign in</h1><p className="muted" style={{fontSize: "15px", marginTop: "8px"}}>Only for PSHR INNOVEX staff. Every action here is recorded.</p><SignInForm /><p style={{fontSize: "15px", marginTop: "16px", textAlign: "center"}}><Link style={{fontWeight: "600"}} href="/admin/sign-in/lost" transitionTypes={["nav-forward"]}>Can&apos;t sign in?</Link></p></div></div></Screen>
  );
}

export const title = "Sign in";
