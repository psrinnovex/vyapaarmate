import { istDay, type Order, type World } from "@shared/sync/model";
import { spoken, timeOf } from "@shared/hours";
import { DAYS, staffFor, toMin, type Day, type DayHours, type Person, type Salon, type TimeOff } from "@shared/mitra/salon";
import type { ChipTone } from "@/ui/controls";

/**
 * Salon and clinic rules, as the website's screens/console/parts/salon.ts and clinic.ts have
 * them: staff hours, who a booking is with, the clinic queue. Pure functions (tested). The data
 * the sync model has no table for yet (hours, doctors, notes) lives on this phone (stores.ts).
 */

// The pure salon rules (hours, leave, who a booking is with) are shared with the website and Mitra.
export { DAYS, dayKey, hoursOn, istMidnight, istMinutes, onLeave, serviceMinutes, staffFor, toMin } from "@shared/mitra/salon";
export type { Day, DayHours, Person, Salon, TimeOff } from "@shared/mitra/salon";
export const DAY_WORD: Record<Day, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };

const day = (start: string, end: string, breakStart = "", breakEnd = ""): DayHours => ({ on: true, start, end, breakStart, breakEnd });
const dayOff = (): DayHours => ({ on: false, start: "10:00", end: "19:00", breakStart: "", breakEnd: "" });
const every = (h: DayHours, off?: Day) => Object.fromEntries(DAYS.map((d) => [d, d === off ? dayOff() : { ...h }])) as Record<Day, DayHours>;

/** A person the owner adds: open every day from 10 am to 7 pm until their hours are set. */
export const newPerson = (id: string, name: string, role: string): Person => ({ id, name, role, week: every(day("10:00", "19:00")), off: [], slot: 15 });

/** Glow Salon's people (the website's demo team, until staff hours have a table). */
export const SALON_PEOPLE: Person[] = [
  { id: "meena", name: "Meena", role: "Senior stylist", week: every(day("10:00", "20:30", "14:00", "14:30"), "tue"), off: [], slot: 15 },
  { id: "ravi", name: "Ravi", role: "Barber", week: every(day("10:00", "20:30", "15:00", "15:30"), "mon"), off: [], slot: 15 },
  { id: "asha", name: "Asha", role: "Beautician", week: every(day("10:00", "13:00")), off: [], slot: 15 },
  {
    id: "divya",
    name: "Divya",
    role: "Stylist",
    week: {
      mon: day("10:00", "19:00", "14:00", "15:00"),
      tue: day("10:00", "19:00", "14:00", "15:00"),
      wed: dayOff(),
      thu: day("10:00", "19:00", "14:00", "15:00"),
      fri: day("10:00", "19:00", "14:00", "15:00"),
      sat: day("09:00", "20:00", "14:00", "15:00"),
      sun: day("11:00", "17:00"),
    },
    off: [{ from: "2026-11-30", to: "2026-12-01", why: "Family function" }],
    slot: 15,
  },
];

// ---------- time in India ----------

/** "14:00" -> "2:00 pm"; short drops ":00" and am/pm ("2"). */
export function clock(hhmm: string, short = false) {
  const t = toMin(hhmm);
  const h = Math.floor(t / 60);
  const m = t % 60;
  const h12 = h % 12 || 12;
  if (short) return m ? `${h12}:${String(m).padStart(2, "0")}` : `${h12}`;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export function summary(d: DayHours) {
  if (!d.on) return "Off";
  return `${clock(d.start)} to ${clock(d.end)}${d.breakStart && d.breakEnd ? `, break ${clock(d.breakStart, true)} to ${clock(d.breakEnd, true)}` : ""}`;
}

export function bookings(world: World, shopId: string) {
  return Object.values(world.orders).filter((o) => o.shopId === shopId && o.status !== "CANCELLED");
}

export const serviceName = (order: Pick<Order, "lines">) => order.lines.map((l) => l.name).join(", ");

export const slotOf = (o: Pick<Order, "slot" | "createdAt">) => o.slot ?? o.createdAt;

export function bookingState(o: Pick<Order, "status" | "cancelReason" | "slot">, now: number): { word: string; tone: ChipTone } {
  if (o.status === "DELIVERED") return { word: "Done", tone: "ok" };
  if (o.status === "PREPARING") return { word: "In the chair", tone: "new" };
  if (o.status === "NEW") return { word: "Asks to book", tone: "new" };
  if (o.status === "CANCELLED") return { word: o.cancelReason === "No-show" ? "No-show" : "Cancelled", tone: "bad" };
  if (now && o.slot && now > o.slot + 5 * 60_000) return { word: "Running late", tone: "wait" };
  return { word: "Confirmed", tone: "ok" };
}

/** What a day's hours get wrong, or "". */
export function dayError(d: DayHours) {
  if (!d.on) return "";
  const pattern = /^([01]?\d|2[0-3]):[0-5]\d$/;
  if (!pattern.test(d.start) || !pattern.test(d.end) || (d.breakStart && !pattern.test(d.breakStart)) || (d.breakEnd && !pattern.test(d.breakEnd))) return "Write times like 10:00 or 19:30";
  if (toMin(d.end) <= toMin(d.start)) return "The day must end after it starts";
  if ((d.breakStart && !d.breakEnd) || (!d.breakStart && d.breakEnd)) return "Give the break a start and an end, or clear both";
  if (d.breakStart && (toMin(d.breakStart) < toMin(d.start) || toMin(d.breakEnd) > toMin(d.end) || toMin(d.breakEnd) <= toMin(d.breakStart))) return "Keep the break inside the working hours";
  return "";
}

/** "30 Nov to 1 Dec", "1 to 3 Dec", "5 Dec". */
export function offRange(o: TimeOff) {
  const fmt = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`));
  if (o.from === o.to) return fmt(o.from);
  const [fd, fm] = fmt(o.from).split(" ");
  const to = fmt(o.to);
  return `${fd} ${fm === to.split(" ")[1] ? "" : `${fm} `}to ${to}`;
}

/** Bookings with this person during the time off that are not done yet. */
export function bookingsToMove(world: World, shopId: string, salon: Salon, person: Person, o: TimeOff) {
  return bookings(world, shopId).filter((b) => staffFor(b, salon) === person.id && b.status !== "DELIVERED" && istDay(slotOf(b)) >= o.from && istDay(slotOf(b)) <= o.to).length;
}

// ---------- clinic ----------

export interface Doctor {
  id: string;
  name: string;
  registered: string;
  qualifications: string;
  council: string;
  reg: string;
  fee: number;
  followUp: number;
  days: string;
  hours: string;
  perPatient: number;
  queue: string;
  /** The last day of leave ("YYYY-MM-DD"); empty while seeing patients. Older phones kept words ("1 Dec"). */
  leaveUntil: string;
}

export const CLINIC_DOCTORS: Doctor[] = [
  { id: "d1", name: "Dr. K. Srinivas", registered: "Dr. Kolli Srinivas", qualifications: "MBBS, MD (General Medicine)", council: "Andhra Pradesh Medical Council", reg: "", fee: 30000, followUp: 15000, days: "Mon to Sat", hours: "10 am to 1 pm", perPatient: 15, queue: "Opens 9:30 am, closes when 30 tokens are given", leaveUntil: "" },
  { id: "d2", name: "Dr. Sameera Shaik", registered: "Dr. Sameera Shaik", qualifications: "MBBS", council: "Andhra Pradesh Medical Council", reg: "", fee: 30000, followUp: 15000, days: "Mon to Fri", hours: "5 to 8 pm", perPatient: 15, queue: "Opens 4:30 pm, closes when 25 tokens are given", leaveUntil: "" },
  { id: "d3", name: "Dr. Farah Siddiqui", registered: "Dr. Farah Siddiqui", qualifications: "MBBS, DCH (Paediatrics)", council: "Andhra Pradesh Medical Council", reg: "", fee: 50000, followUp: 25000, days: "Tue, Thu, Sat", hours: "11 am to 2 pm", perPatient: 20, queue: "Opens 10:30 am, closes when 15 tokens are given", leaveUntil: "1 Dec" },
];

export const newDoctor = (id: string): Doctor => ({ id, name: "New doctor", registered: "", qualifications: "MBBS", council: "Andhra Pradesh Medical Council", reg: "", fee: 30000, followUp: 15000, days: "Mon to Sat", hours: "10 am to 1 pm", perPatient: 15, queue: "Opens 9:30 am, closes when 30 tokens are given", leaveUntil: "" });

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "Mon to Sat", "Tue, Thu, Sat" or "Every day" as the seven days from Monday, for day chips. */
export function daysOf(text: string): boolean[] {
  if (/every\s*day|daily/i.test(text)) return WEEK.map(() => true);
  const on = WEEK.map(() => false);
  for (const part of text.split(",")) {
    const [a, b] = part.split(/\s+to\s+/i).map((w) => WEEK.findIndex((d) => w.trim().toLowerCase().startsWith(d.toLowerCase())));
    if (a < 0) continue;
    for (let i = a; i <= (b !== undefined && b >= a ? b : a); i++) on[i] = true;
  }
  return on;
}

/** The days chosen on chips as the doctor's card reads them: three or more in a row become "Mon to Wed". */
export function daysText(on: boolean[]): string {
  if (on.length === 7 && on.every(Boolean)) return "Every day";
  const parts: string[] = [];
  for (let i = 0; i < 7; i++) {
    if (!on[i]) continue;
    let j = i;
    while (j + 1 < 7 && on[j + 1]) j++;
    if (j - i >= 2) parts.push(`${WEEK[i]} to ${WEEK[j]}`);
    else for (let k = i; k <= j; k++) parts.push(WEEK[k]);
    i = j;
  }
  return parts.join(", ");
}

/** "Opens 9:30 am, closes when 30 tokens are given" as the picker's time and the token count. */
export function queueTimesOf(text: string) {
  const opens = text.match(/opens\s+([\d:.]+\s*(?:am|pm|noon)?)/i);
  const tokens = text.match(/(\d+)\s+tokens?/i);
  return { opens: opens ? timeOf(opens[1]) : "", tokens: tokens ? Number(tokens[1]) : 0 };
}

/** The queue as patients read it, from the picked time and the token count. */
export const queueTimesText = (opens: string, tokens: number) => `Opens ${spoken(opens)}, closes when ${tokens} tokens are given`;

export interface Clinic {
  doctors: Doctor[];
  onDuty: string;
  skipped: string[];
}

/** Clinic tokens start at 1 each day (the shop's order tokens start at 101). */
export const clinicToken = (o: Pick<Order, "token">) => Math.max(1, o.token - 100);

/** Today's queue: who is with the doctor, who waits (checked in first, skipped last), who left. */
export function queueOf(world: World, shopId: string, clinic: Clinic, now: number) {
  const day = istDay(now);
  const today = Object.values(world.orders).filter((o) => o.shopId === shopId && istDay(o.createdAt) === day);
  const seeing = today.filter((o) => o.status === "PREPARING").sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
  const rank = (o: Order) => (clinic.skipped.includes(o.id) ? 1_000 + clinic.skipped.indexOf(o.id) : 0);
  const waiting = today.filter((o) => (o.status === "NEW" || o.status === "ACCEPTED") && o.id !== seeing?.id).sort((a, b) => rank(a) - rank(b) || a.token - b.token);
  const gone = today.filter((o) => o.status === "CANCELLED" || o.status === "DELIVERED" || (o.status === "PREPARING" && o.id !== seeing?.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  const next = waiting.find((o) => o.status === "ACCEPTED" && !clinic.skipped.includes(o.id)) ?? waiting.find((o) => o.status === "ACCEPTED") ?? waiting[0];
  return { today, seeing, waiting, gone, next };
}

/** The doctor on today's queue; none until the clinic adds one. */
export function doctorOnDuty(clinic: Clinic): Doctor | undefined {
  return clinic.doctors.find((d) => d.id === clinic.onDuty && !d.leaveUntil) ?? clinic.doctors.find((d) => !d.leaveUntil) ?? clinic.doctors[0];
}

/** "300" -> 30000 paise; null when it isn't a fee up to ₹10,000. */
export function feeFromRupees(v: string) {
  const n = Number(v.replace(/[^\d]/g, ""));
  return v.trim() && Number.isFinite(n) && n >= 0 && n <= 10_000 ? n * 100 : null;
}
