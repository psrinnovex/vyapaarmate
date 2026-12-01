import Link from "next/link";
import { Icon, ConsoleMain } from "@/ui/vm";
import { RunningTests } from "./parts/mitra";

/** AI9 Tests and results (console) */
export default function ScreenAi9Experiments() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Tests and results
        </h1>
        <Link className="btn ink sm" href="/console/mitra/tip" transitionTypes={["nav-forward"]}>
          <Icon name="plus" size={18} />
          New test
        </Link>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        Pro. Every tip you try is measured: the days after compared with the days before and with similar shops that didn&apos;t change.
      </p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead>
            <tr>
              <th>Test</th>
              <th>Started</th>
              <th>So far</th>
              <th>Verdict</th>
            </tr>
          </thead>
          <tbody>
            <RunningTests />
            <tr>
              <td>
                <b>Filter coffee ₹25 to ₹30</b>
              </td>
              <td>28 Nov, day 5 of 14</td>
              <td>Coffee cups down 4%, coffee money up ₹460</td>
              <td>
                <span className="chip wait">Too early to call</span>
              </td>
            </tr>
            <tr>
              <td>
                <b>Saturday dosa stock +10</b>
              </td>
              <td>14 Nov, done</td>
              <td>22 more sold over 2 Saturdays, no sell-out</td>
              <td>
                <span className="chip ok">Keep it</span>
              </td>
            </tr>
            <tr>
              <td>
                <b>BREAKFAST10 offer</b>
              </td>
              <td>1 Nov, done</td>
              <td>31 extra orders, ₹412 discounts, about ₹1,640 more after discounts</td>
              <td>
                <span className="chip ok">Keep it</span>
              </td>
            </tr>
            <tr>
              <td>
                <b>Close 30 min earlier on Mondays</b>
              </td>
              <td>3 Nov, done</td>
              <td>No orders lost; saved staff hours</td>
              <td>
                <span className="chip ok">Keep it</span>
              </td>
            </tr>
            <tr>
              <td>
                <b>Evening combo ₹95</b>
              </td>
              <td>21 Nov, done</td>
              <td>9 combos sold; evening sales unchanged</td>
              <td>
                <span className="chip">No clear effect</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "16px", fontSize: "14px", lineHeight: "1.5" }}>
        A verdict needs at least 2 weeks and enough orders. If the result could be luck, it says so.
      </div>
    </ConsoleMain>
  );
}

export const title = "Tests and results (console)";
