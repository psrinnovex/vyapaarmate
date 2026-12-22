import { StartLink } from "@/features/launch-live";
import Link from "@/ui/link";
import { SitePage } from "@/ui/vm";

/** W24 Not found */
export default function ScreenW24NotFound() {
  return (
    <SitePage><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "96px 24px 120px"}}><p className="num" style={{fontSize: "clamp(104px, 20vw, 160px)", lineHeight: "1"}}>404</p><h1 className="d" style={{fontSize: "clamp(36px, 6vw, 52px)", marginTop: "8px"}}>This page isn&apos;t here</h1><p style={{fontSize: "19px", marginTop: "12px"}}>The link may be old, or the shop may have changed its name</p><div style={{display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "24px"}}><StartLink className="btn signal lg" href="/shops" who="customer">Find a shop</StartLink><Link className="btn out lg" href="/">Go home</Link></div></div></section></SitePage>
  );
}

