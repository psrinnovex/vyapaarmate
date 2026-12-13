import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { SwitchField } from "@/screens/join/parts/form";
import { FormBoard } from "./parts/settings-form";
import { UpiCard } from "./parts/money-settings";
import { DemoOnly } from "./parts/more-settings";
import { GatewayCard } from "./parts/gateway-card";

/** B44 Getting paid (settings) */
export default function ScreenB44Bank() {
  return (
    <FormBoard id="B44">
    <PhoneScreen area="console" pad="48px 18px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{
            width: "44px",
            height: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginLeft: "-10px",
            color: "inherit",
          }}
          href="/console/more"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Getting paid
        </p>
        <span className="chip ink">Owner only</span>
      </div>
      <UpiCard />
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Cash at the counter</b>
        </span>
        <SwitchField name="cashAtTheCounter" defaultOn label="Cash at the counter" />
      </div>
<GatewayCard />
      <DemoOnly>
      <div className="card" style={{ padding: "14px", marginTop: "10px" }}>
        <p style={{ display: "flex", justifyContent: "space-between" }}>
          <b>Your Cashfree account</b>
          <span className="chip ok">Connected</span>
        </p>
        <p style={{ fontSize: "14px", marginTop: "4px" }}>
          Payments confirm by themselves; cards and netbanking turned on. Settles to HDFC ••4417 next working day.
        </p>
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
        Changing the UPI ID asks for a code on your phone, waits 24 hours, and tells every staff member. It protects you from someone
        swapping it.
      </div>
</DemoOnly>
    </PhoneScreen>
    </FormBoard>
  );
}

export const title = "Getting paid (settings)";
