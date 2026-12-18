import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { PlanLine, SignOut } from "./parts/B63-more-live";
import { LiveShopSign } from "./parts/shop-sign";
import "./shop-ops.css";

/** B63 More (new) */
export default function ScreenB63More() {
  return (
    <PhoneScreen area="console" pad="52px 18px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <LiveShopSign size={14} />
        <span style={{ flex: "1" }}></span>
        <Link className="btn out sm" href="/console/businesses" transitionTypes={["nav-forward"]} style={{ flexShrink: 0 }}>
          Switch shop
        </Link>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", marginTop: "16px" }}>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/bill"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="plus" size={22} />
          New bill
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/bookings"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="calendar" size={22} />
          Bookings
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/customers"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="users" size={22} />
          Customers
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/offers"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="tag" size={22} />
          Offers
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/settings/whatsapp"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="chat" size={22} />
          WhatsApp
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/reports"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="chart" size={22} />
          Reports
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/qr"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="qr" size={22} />
          QR and share
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/mitra"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="star" size={22} />
          Mitra
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/notifications"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="bell" size={22} />
          Alerts
        </Link>
        <Link
          className="panel"
          style={{ padding: "12px", display: "grid", gap: "6px", textDecoration: "none", fontSize: "14px", fontWeight: "600" }}
          href="/console/bills"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="doc" size={22} />
          Bills
        </Link>
      </div>
      <p style={{ fontWeight: "600", marginTop: "18px" }}>Settings</p>
      <div style={{ marginTop: "6px" }}>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/settings"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="store" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Shop profile, logo and hours</span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/settings/ordering"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="sliders" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Ordering rules</span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/settings/bank"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="bank" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Getting paid</span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/settings/printer"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="print" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Printer and bills</span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/settings/language"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="globe" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Language</span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/staff"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="badge" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Staff and roles</span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/settings/plan"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="rupee" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            Plan and billing
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              <PlanLine />
            </span>
          </span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}
          href="/console/businesses"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="plus" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            Your businesses
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Switch, or add another business
            </span>
          </span>
        </Link>
        <Link
          style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}
          href="/console/help"
          transitionTypes={["nav-forward"]}
        >
          <Icon name="help" size={22} />
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>Help</span>
        </Link>
      </div>
      <p style={{ fontSize: "15px", marginTop: "12px" }}>
        <SignOut />
      </p>
    </PhoneScreen>
  );
}

export const title = "More";
