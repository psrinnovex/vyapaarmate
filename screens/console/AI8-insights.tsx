import Link from "@/ui/link";
import { Icon, ConsoleMain } from "@/ui/vm";
import { DrawOnView } from "./parts/mitra";

/** AI8 Insights (console) */
export default function ScreenAi8Insights() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Insights
        </h1>
        <Link className="btn ink sm" href="/console/mitra" transitionTypes={["nav-forward"]}>
          <Icon name="mic" size={18} />
          Ask Mitra
        </Link>
        <Link className="btn out sm" href="/console/mitra/accuracy" transitionTypes={["nav-forward"]}>
          Accuracy
        </Link>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        Mitra for Sri Sai Tiffins, on Pro. Ranges show where the real number should land 8 days in 10.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 420px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>
            Orders, next 7 days
          </p>
          <DrawOnView style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
            <div style={{ flex: "1", display: "grid", justifyItems: "center", gap: "6px" }}>
              <div style={{ position: "relative", width: "100%", height: "170px" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "30%",
                    right: "30%",
                    bottom: "133.0px",
                    height: "28.0px",
                    borderRadius: "6px",
                    background: "rgba(6,112,42,.2)",
                    border: "1.5px solid #06702a",
                  }}
                ></span>
              </div>
              <span className="num" style={{ fontSize: "13px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
                95 to 115
              </span>
              <span className="muted" style={{ fontSize: "12px" }}>
                Sat
              </span>
            </div>
            <div style={{ flex: "1", display: "grid", justifyItems: "center", gap: "6px" }}>
              <div style={{ position: "relative", width: "100%", height: "170px" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "30%",
                    right: "30%",
                    bottom: "112.0px",
                    height: "25.2px",
                    borderRadius: "6px",
                    background: "rgba(6,112,42,.2)",
                    border: "1.5px solid #06702a",
                  }}
                ></span>
              </div>
              <span className="num" style={{ fontSize: "13px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
                80 to 98
              </span>
              <span className="muted" style={{ fontSize: "12px" }}>
                Sun
              </span>
            </div>
            <div style={{ flex: "1", display: "grid", justifyItems: "center", gap: "6px" }}>
              <div style={{ position: "relative", width: "100%", height: "170px" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "30%",
                    right: "30%",
                    bottom: "77.0px",
                    height: "18.2px",
                    borderRadius: "6px",
                    background: "rgba(6,112,42,.2)",
                    border: "1.5px solid #06702a",
                  }}
                ></span>
              </div>
              <span className="num" style={{ fontSize: "13px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
                55 to 68
              </span>
              <span className="muted" style={{ fontSize: "12px" }}>
                Mon
              </span>
            </div>
            <div style={{ flex: "1", display: "grid", justifyItems: "center", gap: "6px" }}>
              <div style={{ position: "relative", width: "100%", height: "170px" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "30%",
                    right: "30%",
                    bottom: "72.8px",
                    height: "19.599999999999998px",
                    borderRadius: "6px",
                    background: "rgba(6,112,42,.2)",
                    border: "1.5px solid #06702a",
                  }}
                ></span>
              </div>
              <span className="num" style={{ fontSize: "13px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
                52 to 66
              </span>
              <span className="muted" style={{ fontSize: "12px" }}>
                Tue
              </span>
            </div>
            <div style={{ flex: "1", display: "grid", justifyItems: "center", gap: "6px" }}>
              <div style={{ position: "relative", width: "100%", height: "170px" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "30%",
                    right: "30%",
                    bottom: "77.0px",
                    height: "18.2px",
                    borderRadius: "6px",
                    background: "rgba(6,112,42,.2)",
                    border: "1.5px solid #06702a",
                  }}
                ></span>
              </div>
              <span className="num" style={{ fontSize: "13px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
                55 to 68
              </span>
              <span className="muted" style={{ fontSize: "12px" }}>
                Wed
              </span>
            </div>
            <div style={{ flex: "1", display: "grid", justifyItems: "center", gap: "6px" }}>
              <div style={{ position: "relative", width: "100%", height: "170px" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "30%",
                    right: "30%",
                    bottom: "84.0px",
                    height: "16.799999999999997px",
                    borderRadius: "6px",
                    background: "rgba(6,112,42,.2)",
                    border: "1.5px solid #06702a",
                  }}
                ></span>
              </div>
              <span className="num" style={{ fontSize: "13px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
                60 to 72
              </span>
              <span className="muted" style={{ fontSize: "12px" }}>
                Thu
              </span>
            </div>
            <div style={{ flex: "1", display: "grid", justifyItems: "center", gap: "6px" }}>
              <div style={{ position: "relative", width: "100%", height: "170px" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "30%",
                    right: "30%",
                    bottom: "92.39999999999999px",
                    height: "19.599999999999998px",
                    borderRadius: "6px",
                    background: "rgba(6,112,42,.2)",
                    border: "1.5px solid #06702a",
                  }}
                ></span>
              </div>
              <span className="num" style={{ fontSize: "13px", lineHeight: "16px", minHeight: "32px", textAlign: "center" }}>
                66 to 80
              </span>
              <span className="muted" style={{ fontSize: "12px" }}>
                Fri
              </span>
            </div>
          </DrawOnView>
        </section>
        <section style={{ flex: "1 1 420px", minWidth: "0" }}>
          <p className="d" style={{ fontSize: "22px" }}>
            Busy hours, last 4 weeks
          </p>
          <div style={{ marginTop: "12px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "44px repeat(7, minmax(0, 1fr))", gap: "3px", fontSize: "11px" }}>
              <span></span>
              <span className="muted" style={{ textAlign: "center" }}>
                Sa
              </span>
              <span className="muted" style={{ textAlign: "center" }}>
                Su
              </span>
              <span className="muted" style={{ textAlign: "center" }}>
                Mo
              </span>
              <span className="muted" style={{ textAlign: "center" }}>
                Tu
              </span>
              <span className="muted" style={{ textAlign: "center" }}>
                We
              </span>
              <span className="muted" style={{ textAlign: "center" }}>
                Th
              </span>
              <span className="muted" style={{ textAlign: "center" }}>
                Fr
              </span>
              <span className="muted">6 am</span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.2)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.25)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.15)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.15)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.15)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.15)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.2)" }}></span>
              <span className="muted">7 am</span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.7)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.6)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.45)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.4)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.45)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.45)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.5)" }}></span>
              <span className="muted">8 am</span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.95)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.85)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.6)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.55)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.6)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.6)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.7)" }}></span>
              <span className="muted">9 am</span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.85)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.8)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.5)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.45)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.5)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.5)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.6)" }}></span>
              <span className="muted">6 pm</span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.4)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.5)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.3)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.2)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.25)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.3)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.45)" }}></span>
              <span className="muted">7 pm</span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.55)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.6)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.35)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.25)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.3)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.35)" }}></span>
              <span style={{ height: "18px", borderRadius: "3px", background: "rgba(6,112,42,0.6)" }}></span>
            </div>
          </div>
          <p className="muted" style={{ fontSize: "13px", marginTop: "8px" }}>
            Darker means more orders. Saturday 8 am is your peak.
          </p>
        </section>
      </div>
      <p className="d" style={{ fontSize: "22px", marginTop: "24px" }}>
        Make ready for tomorrow
      </p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "860px" }}>
          <thead>
            <tr>
              <th>Item</th>
              <th>Forecast</th>
              <th>Last 4 Sundays</th>
              <th>Sold out?</th>
              <th>Suggested stock</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Masala dosa</td>
              <td>62 to 72</td>
              <td>58, 66, 70, 61</td>
              <td>Once, 10:15</td>
              <td>75</td>
              <td>
                <Link className="btn out sm" href="/console/menu" transitionTypes={["nav-forward"]}>
                  Set
                </Link>
              </td>
            </tr>
            <tr>
              <td>Idli, 2 pieces</td>
              <td>48 to 56</td>
              <td>50, 47, 55, 52</td>
              <td>No</td>
              <td>58</td>
              <td>
                <Link className="btn out sm" href="/console/menu" transitionTypes={["nav-forward"]}>
                  Set
                </Link>
              </td>
            </tr>
            <tr>
              <td>Medu vada</td>
              <td>30 to 38</td>
              <td>31, 35, 29, 36</td>
              <td>No</td>
              <td>40</td>
              <td>
                <Link className="btn out sm" href="/console/menu" transitionTypes={["nav-forward"]}>
                  Set
                </Link>
              </td>
            </tr>
            <tr>
              <td>Pesarattu</td>
              <td>14 to 20</td>
              <td>12, 18, 15, 19</td>
              <td>No</td>
              <td>20</td>
              <td>
                <Link className="btn out sm" href="/console/menu" transitionTypes={["nav-forward"]}>
                  Set
                </Link>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="d" style={{ fontSize: "22px", marginTop: "24px" }}>
        Opportunities
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "10px" }}>
        <Link
          className="card"
          style={{ flex: "1 1 260px", padding: "16px", textDecoration: "none", display: "grid", gap: "6px" }}
          href="/console/mitra/tip"
          transitionTypes={["nav-forward"]}
        >
          <b>Evening combo: dosa and coffee at ₹95</b>
          <span className="muted" style={{ fontSize: "14px" }}>
            38% of evening orders already have both
          </span>
          <span>
            <b className="num" style={{ fontSize: "20px" }}>
              ₹600 to ₹1,200
            </b>{" "}
            more a week
          </span>
        </Link>
        <Link
          className="card"
          style={{ flex: "1 1 260px", padding: "16px", textDecoration: "none", display: "grid", gap: "6px" }}
          href="/console/mitra/tip"
          transitionTypes={["nav-forward"]}
        >
          <b>Open 30 minutes earlier on Sundays</b>
          <span className="muted" style={{ fontSize: "14px" }}>
            22 customers opened your page before 6:30 am last Sunday
          </span>
          <span>
            <b className="num" style={{ fontSize: "20px" }}>
              ₹900 to ₹1,600
            </b>{" "}
            more a week
          </span>
        </Link>
        <Link
          className="card"
          style={{ flex: "1 1 260px", padding: "16px", textDecoration: "none", display: "grid", gap: "6px" }}
          href="/console/mitra/regulars"
          transitionTypes={["nav-forward"]}
        >
          <b>Bring back 12 regulars</b>
          <span className="muted" style={{ fontSize: "14px" }}>
            All agreed to offers; none came in 3 weeks
          </span>
          <span>
            <b className="num" style={{ fontSize: "20px" }}>
              ₹700 to ₹1,400
            </b>{" "}
            if a third return
          </span>
        </Link>
      </div>
    </ConsoleMain>
  );
}

export const title = "Insights (console)";
