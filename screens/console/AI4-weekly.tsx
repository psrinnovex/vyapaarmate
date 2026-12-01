import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { DrawOnView, ListenTelugu } from "./parts/mitra";

/** AI4 Weekly report */
export default function ScreenAi4Weekly() {
  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <>
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <ListenTelugu className="btn ink lg" style={{ width: "100%" }} text="ఈ వారం మీ దుకాణం బాగా నడిచింది. వచ్చే వారం శనివారం ఎక్కువ ఆర్డర్లు వచ్చే అవకాశం ఉంది. ఇది అంచనా మాత్రమే.">
              <Icon name="speaker" size={18} />
              Listen in Telugu
            </ListenTelugu>
          </div>
        </>
      }
    >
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
          href="/console/notifications"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Your week
        </p>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        23 to 29 November. On every plan; tests and campaign results on Pro.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "10px" }}>
        <div className="panel" style={{ flex: "1 1 150px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Sales
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            ₹72,700
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            up ₹4,100
          </p>
        </div>
        <div className="panel" style={{ flex: "1 1 150px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Orders
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            466
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            up 21
          </p>
        </div>
      </div>
      <p style={{ fontWeight: "700", marginTop: "16px" }}>What your changes did</p>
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
            <b>Saturday dosa stock +10</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              22 more sold, no sell-out
            </span>
          </span>
          <span className="chip ok">Worked</span>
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
            <b>BREAKFAST10 offer</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              31 extra orders, ₹412 in discounts, about ₹1,640 more after discounts
            </span>
          </span>
          <span className="chip ok">Worked</span>
        </div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            <b>Evening combo</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Too few orders yet to tell
            </span>
          </span>
          <span className="chip wait">Waiting</span>
        </div>
      </div>
      <p style={{ fontWeight: "700", marginTop: "16px" }}>Next week</p>
      <DrawOnView style={{ display: "flex", gap: "4px", height: "112px", marginTop: "6px" }}>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span
            style={{
              width: "60%",
              height: "22px",
              marginTop: "38px",
              borderRadius: "4px",
              background: "rgba(6,112,42,.25)",
              border: "1.5px solid #06702a",
            }}
          ></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            Mon
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span
            style={{
              width: "60%",
              height: "22px",
              marginTop: "40px",
              borderRadius: "4px",
              background: "rgba(6,112,42,.25)",
              border: "1.5px solid #06702a",
            }}
          ></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            Tue
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span
            style={{
              width: "60%",
              height: "22px",
              marginTop: "38px",
              borderRadius: "4px",
              background: "rgba(6,112,42,.25)",
              border: "1.5px solid #06702a",
            }}
          ></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            Wed
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span
            style={{
              width: "60%",
              height: "22px",
              marginTop: "34px",
              borderRadius: "4px",
              background: "rgba(6,112,42,.25)",
              border: "1.5px solid #06702a",
            }}
          ></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            Thu
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span
            style={{
              width: "60%",
              height: "24px",
              marginTop: "26px",
              borderRadius: "4px",
              background: "rgba(6,112,42,.25)",
              border: "1.5px solid #06702a",
            }}
          ></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            Fri
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span
            style={{
              width: "60%",
              height: "26px",
              marginTop: "8px",
              borderRadius: "4px",
              background: "rgba(6,112,42,.25)",
              border: "1.5px solid #06702a",
            }}
          ></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            Sat
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "3px", justifyItems: "center" }}>
          <span
            style={{
              width: "60%",
              height: "26px",
              marginTop: "22px",
              borderRadius: "4px",
              background: "rgba(6,112,42,.25)",
              border: "1.5px solid #06702a",
            }}
          ></span>
          <span className="muted" style={{ fontSize: "10.5px" }}>
            Sun
          </span>
        </div>
      </DrawOnView>
      <p className="muted" style={{ fontSize: "12px", marginTop: "2px" }}>
        Forecast orders each day, low to high
      </p>
      <Link
        className="card"
        style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 14px", marginTop: "12px", textDecoration: "none" }}
        href="/console/mitra/regulars"
        transitionTypes={["nav-forward"]}
      >
        <span style={{ flex: "1" }}>
          <b>12 regulars haven&apos;t come in 3 weeks</b>
          <br />
          <span className="muted" style={{ fontSize: "13px" }}>
            All agreed to offers
          </span>
        </span>
        <Icon name="users" size={22} />
      </Link>
    </PhoneScreen>
  );
}

export const title = "Weekly report";
