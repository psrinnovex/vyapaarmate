import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { AddPrinter, DemoOnly, DeviceList, ToastAct } from "./parts/more-settings";

/** B48 Devices and printers */
export default function ScreenB48Devices() {
  return (
    <PhoneScreen area="console" pad="48px 18px 0"><div style={{display: "flex", alignItems: "center", gap: "4px"}}><Link aria-label="Back" style={{width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit"}} href="/console/more" transitionTypes={["nav-back"]}><Icon name="back" size={22} /></Link><p className="d" style={{fontSize: "26px", flex: "1"}}>Devices and printers</p></div><p style={{fontWeight: "600", marginTop: "10px"}}>Signed in</p><DeviceList /><DemoOnly><p style={{fontWeight: "600", marginTop: "14px"}}>Receipt printer</p><div className="card" style={{padding: "14px", marginTop: "8px", display: "flex", gap: "12px", alignItems: "center"}}><Icon name="print" size={24} /><span style={{flex: "1"}}><b>58 mm Bluetooth printer</b><br /><span className="muted" style={{fontSize: "14px"}}>Prints kitchen tickets on accept</span></span><span className="chip ok">Ready</span></div><div style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "10px"}}><ToastAct button className="btn out sm" style={{width: "100%"}} message="Test slip sent to the 58 mm printer (demo).">Print a test</ToastAct><AddPrinter /></div></DemoOnly></PhoneScreen>
  );
}

export const title = "Devices and printers";
