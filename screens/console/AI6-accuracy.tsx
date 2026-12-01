import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { DrawOnView } from "./parts/mitra";

/** AI6 How good are the predictions */
export default function ScreenAi6Accuracy() {
  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <>
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <Link className="btn out lg" style={{ width: "100%" }} href="/console/mitra/settings" transitionTypes={["nav-forward"]}>
              AI settings
            </Link>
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
          href="/console/mitra"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          How good is this?
        </p>
      </div>
      <p style={{ fontSize: "15px", marginTop: "8px" }}>
        Each green bar is the range we gave in the morning. Each dot is what really happened.
      </p>
      <DrawOnView className="panel" style={{ position: "relative", height: "150px", marginTop: "12px", padding: "0" }}>
        <span
          style={{
            position: "absolute",
            left: "14px",
            bottom: "37px",
            width: "14px",
            height: "18px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "17px",
            bottom: "42px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "38px",
            bottom: "21px",
            width: "14px",
            height: "25px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "41px",
            bottom: "51px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#c21f1f",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "62px",
            bottom: "28px",
            width: "14px",
            height: "23px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "65px",
            bottom: "30px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "86px",
            bottom: "32px",
            width: "14px",
            height: "28px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "89px",
            bottom: "37px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "110px",
            bottom: "46px",
            width: "14px",
            height: "32px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "113px",
            bottom: "81px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#c21f1f",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "134px",
            bottom: "74px",
            width: "14px",
            height: "37px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "137px",
            bottom: "93px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "158px",
            bottom: "41px",
            width: "14px",
            height: "32px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "161px",
            bottom: "53px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "182px",
            bottom: "28px",
            width: "14px",
            height: "28px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "185px",
            bottom: "37px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "206px",
            bottom: "14px",
            width: "14px",
            height: "28px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "209px",
            bottom: "24px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "230px",
            bottom: "23px",
            width: "14px",
            height: "28px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "233px",
            bottom: "35px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "254px",
            bottom: "28px",
            width: "14px",
            height: "28px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "257px",
            bottom: "49px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "278px",
            bottom: "41px",
            width: "14px",
            height: "32px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "281px",
            bottom: "60px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "302px",
            bottom: "78px",
            width: "14px",
            height: "37px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "305px",
            bottom: "118px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#c21f1f",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "326px",
            bottom: "46px",
            width: "14px",
            height: "32px",
            borderRadius: "7px",
            background: "rgba(6,112,42,.18)",
            border: "1px solid #06702a",
          }}
        ></span>
        <span
          style={{
            position: "absolute",
            left: "329px",
            bottom: "56px",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#000",
          }}
        ></span>
      </DrawOnView>
      <p className="muted" style={{ fontSize: "12px", marginTop: "4px" }}>
        Last 14 days. Red dots fell outside the range.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "12px" }}>
        <div className="panel" style={{ flex: "1 1 150px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Inside the range
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            12 of 14
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            days
          </p>
        </div>
        <div className="panel" style={{ flex: "1 1 150px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Usual miss
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            6 orders
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            a day
          </p>
        </div>
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
        <b>Better than a simple guess.</b> Using the same day last week would have missed by 9 orders a day; this misses by 6.
      </div>
      <p style={{ fontWeight: "700", marginTop: "16px" }}>What it learns from</p>
      <ul style={{ margin: "6px 0 0", paddingLeft: "20px", fontSize: "14px", display: "grid", gap: "4px" }}>
        <li>Your own orders since 3 Oct. Forecasts start after 4 weeks of orders.</li>
        <li>Totals from similar tiffin centres in Andhra Pradesh that chose to share, never their customers</li>
        <li>Festivals, holidays and the weather forecast</li>
      </ul>
    </PhoneScreen>
  );
}

export const title = "How good are the predictions";
