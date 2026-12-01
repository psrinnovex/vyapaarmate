import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { OnceButton } from "./parts/mitra";

/** AI11 Salon week ahead */
export default function ScreenAi11Salon() {
  return (
    <PhoneScreen area="console" pad="48px 16px 0">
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
          href="/console/bookings"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Week ahead
        </p>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Glow Salon, 30 Nov to 6 Dec
      </p>
      <div style={{ display: "flex", gap: "6px", marginTop: "12px" }}>
        <div style={{ flex: "1" }}>
          <div
            style={{
              height: "70px",
              display: "flex",
              flexDirection: "column-reverse",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#f2f4f0",
            }}
          >
            <span style={{ height: "40%", background: "#000" }}></span>
            <span style={{ height: "15%", background: "rgba(30,201,38,.5)" }}></span>
          </div>
          <p className="muted" style={{ fontSize: "10.5px", textAlign: "center", marginTop: "3px" }}>
            Mon
          </p>
        </div>
        <div style={{ flex: "1" }}>
          <div
            style={{
              height: "70px",
              display: "flex",
              flexDirection: "column-reverse",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#f2f4f0",
            }}
          >
            <span style={{ height: "30%", background: "#000" }}></span>
            <span style={{ height: "30%", background: "rgba(30,201,38,.5)" }}></span>
          </div>
          <p className="muted" style={{ fontSize: "10.5px", textAlign: "center", marginTop: "3px" }}>
            Tue
          </p>
        </div>
        <div style={{ flex: "1" }}>
          <div
            style={{
              height: "70px",
              display: "flex",
              flexDirection: "column-reverse",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#f2f4f0",
            }}
          >
            <span style={{ height: "25%", background: "#000" }}></span>
            <span style={{ height: "20%", background: "rgba(30,201,38,.5)" }}></span>
          </div>
          <p className="muted" style={{ fontSize: "10.5px", textAlign: "center", marginTop: "3px" }}>
            Wed
          </p>
        </div>
        <div style={{ flex: "1" }}>
          <div
            style={{
              height: "70px",
              display: "flex",
              flexDirection: "column-reverse",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#f2f4f0",
            }}
          >
            <span style={{ height: "45%", background: "#000" }}></span>
            <span style={{ height: "20%", background: "rgba(30,201,38,.5)" }}></span>
          </div>
          <p className="muted" style={{ fontSize: "10.5px", textAlign: "center", marginTop: "3px" }}>
            Thu
          </p>
        </div>
        <div style={{ flex: "1" }}>
          <div
            style={{
              height: "70px",
              display: "flex",
              flexDirection: "column-reverse",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#f2f4f0",
            }}
          >
            <span style={{ height: "60%", background: "#000" }}></span>
            <span style={{ height: "25%", background: "rgba(30,201,38,.5)" }}></span>
          </div>
          <p className="muted" style={{ fontSize: "10.5px", textAlign: "center", marginTop: "3px" }}>
            Fri
          </p>
        </div>
        <div style={{ flex: "1" }}>
          <div
            style={{
              height: "70px",
              display: "flex",
              flexDirection: "column-reverse",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#f2f4f0",
            }}
          >
            <span style={{ height: "85%", background: "#000" }}></span>
            <span style={{ height: "10%", background: "rgba(30,201,38,.5)" }}></span>
          </div>
          <p className="muted" style={{ fontSize: "10.5px", textAlign: "center", marginTop: "3px" }}>
            Sat
          </p>
        </div>
        <div style={{ flex: "1" }}>
          <div
            style={{
              height: "70px",
              display: "flex",
              flexDirection: "column-reverse",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#f2f4f0",
            }}
          >
            <span style={{ height: "70%", background: "#000" }}></span>
            <span style={{ height: "15%", background: "rgba(30,201,38,.5)" }}></span>
          </div>
          <p className="muted" style={{ fontSize: "10.5px", textAlign: "center", marginTop: "3px" }}>
            Sun
          </p>
        </div>
      </div>
      <p style={{ display: "flex", gap: "14px", fontSize: "12px", marginTop: "6px" }}>
        <span>
          <span style={{ display: "inline-block", width: "10px", height: "10px", background: "#000", borderRadius: "2px" }}></span> Booked
        </span>
        <span>
          <span
            style={{ display: "inline-block", width: "10px", height: "10px", background: "rgba(30,201,38,.5)", borderRadius: "2px" }}
          ></span>{" "}
          Likely to fill
        </span>
        <span className="muted">Grey: likely empty</span>
      </p>
      <p style={{ fontWeight: "700", marginTop: "16px" }}>Tips</p>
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
            <b>Tuesday 3 to 6 pm looks empty</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Offer it to 18 regulars who agreed; they usually book midweek
            </span>
          </span>
          <Link className="btn out sm" href="/console/campaigns/new" transitionTypes={["nav-forward"]}>
            Offer
          </Link>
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
            <b>2 bookings may not turn up</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Booked 6+ days ahead by first-time customers. Send a reminder the evening before.
            </span>
          </span>
          <OnceButton label="Remind" done="Reminder set" message="Reminder goes to both customers at 7 pm the evening before (demo)." />
        </div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            <b>Divya is booked solid on Saturday</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Move 1 walk-in hour to Meena, who has 3 free slots
            </span>
          </span>
          <Link className="btn out sm" href="/console/staff/hours" transitionTypes={["nav-forward"]}>
            See
          </Link>
        </div>
      </div>
    </PhoneScreen>
  );
}

export const title = "Salon week ahead";
