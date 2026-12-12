import Link from "next/link";
import { Icon, SitePage } from "@/ui/vm";
import { DemoLive } from "./parts/sync-lab";

/** W05 Live demo */
export default function ScreenW05Demo() {
  return (
    <SitePage><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "64px 24px 40px"}}><h1 className="d" style={{fontSize: "clamp(42px, 8vw, 72px)", fontWeight: "790", maxWidth: "16ch"}}>Try VyapaarMate with a sample shop</h1><p style={{fontSize: "20px", marginTop: "18px", maxWidth: "62ch"}}>Pick who you want to be. Everything here is sample data for Sri Sai Tiffins, and nothing is charged or sent.</p></div></section><section><div style={{maxWidth: "1240px", margin: "0 auto", padding: "8px 24px 96px"}}><div style={{display: "flex", flexWrap: "wrap", gap: "16px"}}><Link className="card" style={{flex: "1 1 300px", padding: "24px", textDecoration: "none", display: "grid", gap: "10px"}} href="/console"><span style={{width: "56px", height: "56px", borderRadius: "16px", background: "#000", color: "#1ec926", display: "flex", alignItems: "center", justifyContent: "center"}}><Icon name="store" size={28} /></span><p className="d" style={{fontSize: "28px"}}>The owner</p><p style={{fontSize: "16px"}}>Accept orders, tap Received, mark sold out, and watch the counter screen change</p><span className="btn out" style={{width: "fit-content"}}>Open the owner&apos;s phone</span></Link><Link className="card" style={{flex: "1 1 300px", padding: "24px", textDecoration: "none", display: "grid", gap: "10px"}} href="/s/sri-sai-tiffins"><span style={{width: "56px", height: "56px", borderRadius: "16px", background: "#000", color: "#1ec926", display: "flex", alignItems: "center", justifyContent: "center"}}><Icon name="user" size={28} /></span><p className="d" style={{fontSize: "28px"}}>A customer</p><p style={{fontSize: "16px"}}>Order dosa and coffee, pay with a pretend UPI app, and track it live</p><span className="btn out" style={{width: "fit-content"}}>Open the shop page</span></Link></div><p className="muted" style={{fontSize: "15px", marginTop: "18px"}}>Tip: open the owner and the customer in two tabs side by side to see live sync</p><DemoLive /></div></section></SitePage>
  );
}

