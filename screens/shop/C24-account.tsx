import Link from "next/link";
import { CustomerTabs, PhoneScreen } from "@/ui/vm";
import { AccountHead, SignOutRow } from "./parts/account";

const row = { display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" } as const;
const icon = { display: "block", flexShrink: 0, width: "30px", height: "30px" } as const;

/** C24 Account and profile */
export default function Screen() {
  return (
    <PhoneScreen area="shop" pad="52px 16px 0" tabs={<CustomerTabs active="account" />}>
      <AccountHead />
      <div style={{ marginTop: "14px" }}>
        <Link style={row} href="/me/bookings" transitionTypes={["nav-forward"]}>
          <img src="/clay/spiral_calendar.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>My bookings</span>
        </Link>
        <Link style={row} href="/me/saved" transitionTypes={["nav-forward"]}>
          <img src="/clay/red_heart.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Saved shops</span>
        </Link>
        <Link style={row} href="/me/privacy" transitionTypes={["nav-forward"]}>
          <img src="/clay/shield.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Privacy and consent</span>
        </Link>
        <Link style={row} href="/me/data" transitionTypes={["nav-forward"]}>
          <img src="/clay/package.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Download my data</span>
        </Link>
        <Link style={row} href="/me/settings" transitionTypes={["nav-forward"]}>
          <img src="/clay/gear.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Settings<br /><span className="muted" style={{ fontSize: "14px" }}>Language, notifications</span></span>
        </Link>
        <Link style={row} href="/me/help" transitionTypes={["nav-forward"]}>
          <img src="/clay/speech_balloon.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Help</span>
        </Link>
        <Link style={row} href="/legal" transitionTypes={["nav-forward"]}>
          <img src="/clay/memo.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Privacy, in short</span>
        </Link>
        <SignOutRow />
        <Link style={{ ...row, borderBottom: 0 }} href="/me/delete" transitionTypes={["nav-forward"]}>
          <img src="/clay/wastebasket.png" alt="" width="30" height="30" style={icon} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35", color: "#c21f1f" }}>Delete my account</span>
        </Link>
      </div>
      <p className="muted" style={{ fontSize: "12px", marginTop: "10px" }}>
        VyapaarMate 2.0.1. Run by PSHR INNOVEX PRIVATE LIMITED.
      </p>
    </PhoneScreen>
  );
}

export const title = "Account and profile";
