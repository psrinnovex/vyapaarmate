/**
 * B46 Staff and roles, as the website's screens/console/parts/staff-qr.tsx has it: the people (each
 * reached by mobile number, or by email when they have none), the roles, and (with real data) the
 * team API: GET and POST /api/v2/team, PATCH and DELETE /api/v2/team/<id>. The demo keeps its
 * sample team on the phone.
 */

export interface Person {
  id: string;
  name: string;
  contact: string;
  role: string;
  uses: string;
  last: string;
}

export interface TeamPerson {
  id: string;
  name: string;
  phone: string | null;
  /** Set for someone invited by email, with no mobile number. */
  email?: string | null;
  role: string;
  lastActive: number | null;
  you: boolean;
}

export const ROLES = ["Manager", "Cashier", "Receptionist", "Service staff", "Kitchen"];
export const USES: Record<string, string> = { Manager: "Phone app", Cashier: "Counter screen", Receptionist: "Counter screen", "Service staff": "Phone app", Kitchen: "Wall tablet" };

export const DEMO_PEOPLE: Person[] = [
  { id: "owner", name: "Venkata Ramana", contact: "+91 98490 12345", role: "Owner", uses: "Phone app, console", last: "Now" },
  { id: "srinivas", name: "Srinivas", contact: "+91 99887 66554", role: "Manager", uses: "Phone app", last: "Today 9:02 am" },
  { id: "lakshmi", name: "Lakshmi", contact: "PIN on counter screen", role: "Cashier", uses: "Counter screen", last: "Today 12:41 pm" },
  { id: "ravi", name: "Ravi", contact: "+91 90000 11122", role: "Service staff", uses: "Phone app", last: "Yesterday" },
  { id: "kitchen", name: "Kitchen tablet", contact: "Paired 2 Nov", role: "Kitchen", uses: "Wall tablet", last: "Now" },
];

/** What each role can do (the board's table, one row per ability: the roles that have it). */
export const ABILITIES: { can: string; roles: string[] }[] = [
  { can: "Take and accept orders", roles: ["Owner", "Manager", "Cashier", "Receptionist"] },
  { can: "Mark food ready", roles: ["Owner", "Manager", "Cashier", "Kitchen"] },
  { can: "Tap Received for UPI", roles: ["Owner", "Manager", "Cashier", "Receptionist"] },
  { can: "Check in patients and bookings", roles: ["Owner", "Manager", "Cashier", "Receptionist", "Service staff"] },
  { can: "Refund and cancel", roles: ["Owner", "Manager"] },
  { can: "Change menu and prices", roles: ["Owner", "Manager"] },
  { can: "See money totals", roles: ["Owner", "Manager"] },
  { can: "Message customers", roles: ["Owner", "Manager"] },
  { can: "Bank, plan, staff", roles: ["Owner"] },
];

export const isPhoneRole = (role: string) => role === "Manager" || role === "Service staff" || role === "Owner";
export const contactOf = (phone: string) => (phone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : "PIN on counter screen");

const lastFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

/** A person from the team API, in the words the board uses. */
export function shown(t: TeamPerson): Person {
  return {
    id: t.id,
    name: t.you ? `${t.name} (you)` : t.name,
    contact: t.phone ? contactOf(t.phone) : (t.email ?? ""),
    role: t.role,
    uses: t.role === "Owner" ? "Phone app, console" : USES[t.role] ?? "Phone app",
    last: t.lastActive ? lastFmt.format(t.lastActive).replace("AM", "am").replace("PM", "pm") : "Invited, not joined yet",
  };
}
