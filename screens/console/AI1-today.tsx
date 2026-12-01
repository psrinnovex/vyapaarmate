import Link from "next/link";
import { Icon, PhoneScreen, CountUp } from "@/ui/vm";
import { DrawOnView } from "./parts/mitra";

/** AI1 Today's plan (morning) */
export default function ScreenAi1Today() {
  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <>
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <Link className="btn signal lg" style={{ width: "100%" }} href="/console/menu" transitionTypes={["nav-forward"]}>
                Set today&apos;s stock
              </Link>
              <Link className="btn ink lg" style={{ width: "100%" }} href="/console/mitra/ask" transitionTypes={["nav-forward"]}>
                <Icon name="mic" size={18} />
                Ask
              </Link>
            </div>
          </div>
        </>
      }
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
        <span className="chip">Growth and Pro</span>
      </div>
      <p className="muted" style={{ fontSize: "13px", marginTop: "6px" }}>
        Saturday 28 November, 5:45 am
      </p>
      <div className="night" style={{ borderRadius: "16px", padding: "14px 16px", marginTop: "12px" }}>
        <p style={{ fontSize: "13px", color: "#a6ada3" }}>Forecast for today</p>
        <p style={{ marginTop: "2px" }}>
          <span className="num" style={{ fontSize: "34px", color: "#1ec926" }}>
            <CountUp to={95} /> to <CountUp to={115} />
          </span>{" "}
          <span style={{ fontSize: "15px" }}>orders</span>
        </p>
        <p style={{ fontSize: "14px", marginTop: "2px" }}>About ₹13,500 to ₹16,000. Saturdays run about 18% above your weekdays.</p>
      </div>
      <p className="d" style={{ fontSize: "20px", marginTop: "16px" }}>
        Make ready by 7 am
      </p>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", padding: "9px 0", borderBottom: "1px solid #dfe3dc" }}>
        <span className="veg"></span>
        <span style={{ flex: "1", fontSize: "15px" }}>
          <b>Masala dosa</b>
          <br />
          <span className="muted" style={{ fontSize: "13px" }}>
            Sold out by 9:40 the last 3 Saturdays
          </span>
        </span>
        <span style={{ textAlign: "right" }}>
          <b className="num" style={{ fontSize: "20px" }}>
            70 to 80
          </b>
          <br />
          <span className="muted" style={{ fontSize: "12px" }}>
            portions
          </span>
        </span>
      </div>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", padding: "9px 0", borderBottom: "1px solid #dfe3dc" }}>
        <span className="veg"></span>
        <span style={{ flex: "1", fontSize: "15px" }}>
          <b>Idli, 2 pieces</b>
          <br />
          <span className="muted" style={{ fontSize: "13px" }}>
            Steady on Saturdays
          </span>
        </span>
        <span style={{ textAlign: "right" }}>
          <b className="num" style={{ fontSize: "20px" }}>
            60 to 70
          </b>
          <br />
          <span className="muted" style={{ fontSize: "12px" }}>
            plates
          </span>
        </span>
      </div>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", padding: "9px 0", borderBottom: "1px solid #dfe3dc" }}>
        <span className="veg"></span>
        <span style={{ flex: "1", fontSize: "15px" }}>
          <b>Medu vada</b>
          <br />
          <span className="muted" style={{ fontSize: "13px" }}>
            Up when it rains
          </span>
        </span>
        <span style={{ textAlign: "right" }}>
          <b className="num" style={{ fontSize: "20px" }}>
            45 to 55
          </b>
          <br />
          <span className="muted" style={{ fontSize: "12px" }}>
            pieces
          </span>
        </span>
      </div>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", padding: "9px 0", borderBottom: "1px solid #dfe3dc" }}>
        <span className="veg"></span>
        <span style={{ flex: "1", fontSize: "15px" }}>
          <b>Filter coffee</b>
          <br />
          <span className="muted" style={{ fontSize: "13px" }}>
            With 9 in 10 breakfasts
          </span>
        </span>
        <span style={{ textAlign: "right" }}>
          <b className="num" style={{ fontSize: "20px" }}>
            140 to 160
          </b>
          <br />
          <span className="muted" style={{ fontSize: "12px" }}>
            cups
          </span>
        </span>
      </div>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "14px" }}>
        <b>Busiest hours</b>
        <span className="muted" style={{ fontSize: "13px" }}>
          2 on the counter 7:30 to 9:30
        </span>
      </p>
      <DrawOnView style={{ display: "flex", gap: "6px", alignItems: "flex-end", height: "92px", marginTop: "6px" }}>
        <div style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
          <span style={{ width: "100%", height: "18px", borderRadius: "4px 4px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "11px" }}>
            6
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
          <span style={{ width: "100%", height: "46px", borderRadius: "4px 4px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "11px" }}>
            7
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
          <span style={{ width: "100%", height: "72px", borderRadius: "4px 4px 0 0", background: "#1ec926" }}></span>
          <span className="muted" style={{ fontSize: "11px" }}>
            8
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
          <span style={{ width: "100%", height: "66px", borderRadius: "4px 4px 0 0", background: "#1ec926" }}></span>
          <span className="muted" style={{ fontSize: "11px" }}>
            9
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
          <span style={{ width: "100%", height: "30px", borderRadius: "4px 4px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "11px" }}>
            10
          </span>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "4px", justifyItems: "center" }}>
          <span style={{ width: "100%", height: "14px", borderRadius: "4px 4px 0 0", background: "#000" }}></span>
          <span className="muted" style={{ fontSize: "11px" }}>
            11
          </span>
        </div>
      </DrawOnView>
      <p className="muted" style={{ fontSize: "13px", marginTop: "4px", display: "flex", gap: "6px" }}>
        <Icon name="info" size={14} />
        <span>
          Last 4 Saturdays, the real total landed inside the range 3 times.{" "}
          <Link style={{ fontWeight: "600" }} href="/console/mitra/accuracy" transitionTypes={["nav-forward"]}>
            How good is this?
          </Link>
        </span>
      </p>
    </PhoneScreen>
  );
}

export const title = "Today's plan (morning)";
