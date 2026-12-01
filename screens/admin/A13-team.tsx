import { ConsoleMain } from "@/ui/vm";
import { TeamBoard } from "./parts/people";

/** A13 Support team */
export default function ScreenA13Team() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <TeamBoard />
      <p className="d" style={{ fontSize: "22px", marginTop: "24px" }}>
        Roles
      </p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "700px" }}>
          <thead>
            <tr>
              <th>Role</th>
              <th>Can do</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Support agent</td>
              <td>Answer tickets, look up orders, see shop details</td>
            </tr>
            <tr>
              <td>Support lead</td>
              <td>Plus assign tickets, approve shops, hide listings</td>
            </tr>
            <tr>
              <td>Admin</td>
              <td>Plus suspend shops, plans and coupons, settings, team, breach response</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: "13px", marginTop: "10px" }}>
        Everyone signs in with an authenticator app. Roles change only with an admin&apos;s approval, and it&apos;s logged.
      </p>
    </ConsoleMain>
  );
}

export const title = "Support team";
