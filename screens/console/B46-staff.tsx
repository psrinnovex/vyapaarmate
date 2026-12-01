import { Icon, ConsoleMain } from "@/ui/vm";
import { StaffPeople } from "./parts/staff-qr";

/** B46 Staff and roles */
export default function ScreenB46Staff() {
  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <StaffPeople />
      <p className="d" style={{ fontSize: "22px", marginTop: "24px" }}>
        What each role can do
      </p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "760px" }}>
          <thead>
            <tr>
              <th>Can they…</th>
              <th>Owner</th>
              <th>Manager</th>
              <th>Cashier</th>
              <th>Receptionist</th>
              <th>Service staff</th>
              <th>Kitchen</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Take and accept orders</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
            <tr>
              <td>Mark food ready</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
            </tr>
            <tr>
              <td>Tap Received for UPI</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
            <tr>
              <td>Check in patients and bookings</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
            <tr>
              <td>Refund and cancel</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
            <tr>
              <td>Change menu and prices</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
            <tr>
              <td>See money totals</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
            <tr>
              <td>Message customers</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
            <tr>
              <td>Bank, plan, staff</td>
              <td>
                <Icon name="check" size={18} />
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
              <td>
                <span className="muted">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </ConsoleMain>
  );
}

export const title = "Staff and roles";
