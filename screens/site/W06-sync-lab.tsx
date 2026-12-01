import { SitePage } from "@/ui/vm";
import { SyncLab } from "./parts/sync-lab";

/** W06 Sync lab */
export default function ScreenW06SyncLab() {
  return (
    <SitePage><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "64px 24px 40px"}}><h1 className="d" style={{fontSize: "clamp(40px, 7vw, 60px)", fontWeight: "790", maxWidth: "16ch"}}>Change it on one screen. Watch the others.</h1><p style={{fontSize: "20px", marginTop: "18px", maxWidth: "62ch"}}>Three real screens of the demo shop share one live log. Switch a screen&apos;s internet off, make changes, and switch it back.</p></div></section><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "8px 24px 96px"}}><SyncLab /></div></section></SitePage>
  );
}

