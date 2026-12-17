import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";

import { FormBoard } from "./parts/settings-form";
import { DemoOnly, StoppedOffers, WhatsAppUpdates } from "./parts/more-settings";

/** B45 WhatsApp */
export default function ScreenB45Whatsapp() {
  return (
    <FormBoard id="B45">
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
          WhatsApp
        </p>
      </div>
<DemoOnly>
      <div className="card" style={{ padding: "14px", marginTop: "8px" }}>
        <p style={{ display: "flex", justifyContent: "space-between" }}>
          <b>+91 98490 12345</b>
          <span className="chip ok">Connected</span>
        </p>
        <p className="muted" style={{ fontSize: "14px" }}>
          Sri Sai Tiffins, WhatsApp Business. Messages go from your number.
        </p>
      </div>
      <p style={{ fontWeight: "600", marginTop: "14px" }}>Message templates</p>
      <div style={{ marginTop: "6px" }}>
        <div
          style={{
            display: "flex",
            gap: "12px",
            alignItems: "center",
            padding: "12px 0",
            borderBottom: "1px solid #dfe3dc",
            textDecoration: "none",
            color: "inherit",
          }}
        >
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            Order received
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Order updates
            </span>
          </span>
          <span className="chip ok">Approved</span>
        </div>
        <div
          style={{
            display: "flex",
            gap: "12px",
            alignItems: "center",
            padding: "12px 0",
            borderBottom: "1px solid #dfe3dc",
            textDecoration: "none",
            color: "inherit",
          }}
        >
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            Ready for pickup
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Order updates
            </span>
          </span>
          <span className="chip ok">Approved</span>
        </div>
        <div
          style={{
            display: "flex",
            gap: "12px",
            alignItems: "center",
            padding: "12px 0",
            borderBottom: "1px solid #dfe3dc",
            textDecoration: "none",
            color: "inherit",
          }}
        >
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            Weekend offer
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Offers
            </span>
          </span>
          <span className="chip ok">Approved</span>
        </div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            New evening menu
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Offers
            </span>
          </span>
          <span className="chip wait">With Meta</span>
        </div>
      </div>
</DemoOnly>
      <WhatsAppUpdates />
      <p style={{ fontWeight: "600", marginTop: "14px" }}>Stopped offers</p>
      <StoppedOffers />
<DemoOnly>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "10px", fontSize: "14px", lineHeight: "1.5" }}>
        On Free, updates open WhatsApp on your phone with the message ready to send. Growth and Pro send them by themselves.
      </div>
</DemoOnly>
    </PhoneScreen>
    </FormBoard>
  );
}

export const title = "WhatsApp";
