import { Screen } from "@/ui/vm";

/** W27 Maintenance */
export default function ScreenW27Maintenance() {
  return (
    <Screen><main id="main" className="vm night" style={{width: "100%", minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 20px", textAlign: "center"}}><div style={{maxWidth: "620px"}}><img src="/brand/mark-on-dark.webp" alt="" style={{width: "72px", height: "72px", margin: "0 auto"}} /><h1 className="d" style={{fontSize: "clamp(40px, 7vw, 56px)", marginTop: "24px"}}>Back by 4:30 am</h1><p style={{fontSize: "19px", marginTop: "14px", color: "#a6ada3"}}>We&apos;re upgrading VyapaarMate between 3:30 and 4:30 am on Sunday 29 November, before shops open.</p><div className="raised" style={{padding: "18px", marginTop: "24px", textAlign: "left", fontSize: "16px", lineHeight: "1.6"}}>Shop apps keep working offline and send everything when we&apos;re back. Customers can&apos;t place new orders until then.</div></div></main></Screen>
  );
}

