import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { TipActions } from "./parts/mitra";

/** AI3 A tip, with its reasons */
export default function ScreenAi3Tip() {
  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <>
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <TipActions />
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
          Tip
        </p>
        <span className="chip wait">Estimate</span>
      </div>
      <span className="chip">Price tests: Pro</span>
      <h1 className="d" style={{ fontSize: "30px", marginTop: "10px" }}>
        Try filter coffee at ₹30 for two weeks
      </h1>
      <p style={{ fontWeight: "700", marginTop: "16px" }}>Why</p>
      <ul style={{ margin: "6px 0 0", paddingLeft: "20px", fontSize: "15px", display: "grid", gap: "6px" }}>
        <li>9 in 10 breakfast orders include coffee, and it hasn&apos;t changed price since you joined</li>
        <li>Similar tiffin centres in Vijayawada charge ₹25 to ₹35</li>
        <li>Your coffee orders didn&apos;t drop when idli went from ₹40 to ₹45</li>
      </ul>
      <div className="card" style={{ padding: "14px", marginTop: "14px" }}>
        <p className="muted" style={{ fontSize: "13px" }}>
          If fewer than 1 in 10 people skip coffee
        </p>
        <p style={{ marginTop: "2px" }}>
          <b className="num" style={{ fontSize: "20px" }}>
            ₹800 to ₹1,500
          </b>{" "}
          more a week
        </p>
        <p className="muted" style={{ fontSize: "13px", marginTop: "4px" }}>
          If more skip it, you could lose up to ₹400 a week. The test tells you which.
        </p>
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
        How the test works: you change the price, we compare the next two weeks with the two before and with similar shops that didn&apos;t
        change, then tell you to keep it or go back.
      </div>
    </PhoneScreen>
  );
}

export const title = "A tip, with its reasons";
