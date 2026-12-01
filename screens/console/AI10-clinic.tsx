import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { DrawOnView, OnceButton } from "./parts/mitra";

/** AI10 Clinic day ahead */
export default function ScreenAi10Clinic() {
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
          href="/console/reception"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Today at the clinic
        </p>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Care Clinic, Thursday. Queue and staffing hints only: token counts and times, never patients or health details.
      </p>
      <div className="night" style={{ borderRadius: "16px", padding: "14px 16px", marginTop: "12px" }}>
        <p style={{ fontSize: "13px", color: "#a6ada3" }}>Forecast: patients</p>
        <p>
          <span className="num" style={{ fontSize: "32px", color: "#1ec926" }}>
            42 to 50
          </span>
        </p>
        <p style={{ fontSize: "14px" }}>Thursdays after a holiday run busy.</p>
      </div>
      <p style={{ fontWeight: "700", marginTop: "16px" }}>Patients per hour and the wait</p>
      <DrawOnView style={{ display: "flex", gap: "6px", alignItems: "flex-end", height: "104px", marginTop: "8px" }}>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span className="num" style={{ fontSize: "11px" }}>
            15m
          </span>
          <span style={{ width: "100%", height: "42px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            10
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span className="num" style={{ fontSize: "11px" }}>
            25m
          </span>
          <span style={{ width: "100%", height: "63px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            11
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span className="num" style={{ fontSize: "11px" }}>
            40m
          </span>
          <span style={{ width: "100%", height: "77px", borderRadius: "3px 3px 0 0", background: "#c21f1f" }}></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            12
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span className="num" style={{ fontSize: "11px" }}>
            20m
          </span>
          <span style={{ width: "100%", height: "49px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            5
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span className="num" style={{ fontSize: "11px" }}>
            35m
          </span>
          <span style={{ width: "100%", height: "70px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            6
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span className="num" style={{ fontSize: "11px" }}>
            10m
          </span>
          <span style={{ width: "100%", height: "35px", borderRadius: "3px 3px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            7
          </span>
        </div>
      </DrawOnView>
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
            <b>Stop new tokens at 34 for the morning</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              After 34, waits pass 45 minutes before 1 pm
            </span>
          </span>
          <OnceButton label="Set" done="Set" message="Morning tokens stop at 34. Patients after that are offered an evening time." />
        </div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            <b>Tell patients to come at their time</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Each token sees an arrival time in the app, updated live
            </span>
          </span>
          <span className="chip ok">On</span>
        </div>
      </div>
    </PhoneScreen>
  );
}

export const title = "Clinic day ahead";
