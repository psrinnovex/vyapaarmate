import { IST_OFFSET_MS, type Order, type World } from "@/features/sync/model";
import { syncMode } from "@/features/sync/runtime";
import { localStore } from "./local-store";
import { SALON_SHOP } from "./live";

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_WORD: Record<Day, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };

export interface DayHours {
  on: boolean;
  start: string;
  end: string;
  breakStart: string;
  breakEnd: string;
}

export interface TimeOff {
  from: string;
  to: string;
  why: string;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  week: Record<Day, DayHours>;
  off: TimeOff[];
  slot: number;
}

const day = (start: string, end: string, breakStart = "", breakEnd = ""): DayHours => ({ on: true, start, end, breakStart, breakEnd });
const off = (): DayHours => ({ on: false, start: "10:00", end: "19:00", breakStart: "", breakEnd: "" });
const every = (h: DayHours, dayOff?: Day) => Object.fromEntries(DAYS.map((d) => [d, d === dayOff ? off() : { ...h }])) as Record<Day, DayHours>;

const people: Person[] = [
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
      wed: off(),
      thu: day("10:00", "19:00", "14:00", "15:00"),
      fri: day("10:00", "19:00", "14:00", "15:00"),
      sat: day("09:00", "20:00", "14:00", "15:00"),
      sun: day("11:00", "17:00")
    },
    off: [{ from: "2026-11-30", to: "2026-12-01", why: "Family function" }],
    slot: 15
  }
];

/** A person the owner adds: open every day from 10 am to 7 pm until their hours are set. */
export function newPerson(id: string, name: string, role: string): Person {
  return { id, name, role, week: every(day("10:00", "19:00")), off: [], slot: 15 };
}

/**
 * The salon's people, their hours, walk-in assignments and notes for stylists. The demo starts
 * with Glow Salon's four; a real salon starts with nobody and adds its own.
 */
export const salonStore = localStore("vyapaarmate.salon.v1", {
  people: syncMode() === "remote" ? [] : people,
  assigned: {} as Record<string, string>,
  notes: {} as Record<string, string>
});

export type Salon = ReturnType<typeof salonStore.get>;

// ---------- time in India ----------

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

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

export const istMidnight = (at: number) => Math.floor((at + IST_OFFSET_MS) / 86_400_000) * 86_400_000 - IST_OFFSET_MS;
export const istMinutes = (at: number) => Math.floor((at - istMidnight(at)) / 60_000);
export const istDate = (at: number) => new Date(at + IST_OFFSET_MS).toISOString().slice(0, 10);
export const dayKey = (at: number): Day => DAYS[(new Date(at + IST_OFFSET_MS).getUTCDay() + 6) % 7];

export function onLeave(person: Person, at: number) {
  const d = istDate(at);
  return person.off.find((o) => o.from <= d && d <= o.to) ?? null;
}

/** Working hours on the day of `at`, in minutes from midnight, or null when off. */
export function hoursOn(person: Person, at: number) {
  if (onLeave(person, at)) return null;
  const h = person.week[dayKey(at)];
  return h.on ? { start: toMin(h.start), end: toMin(h.end), h } : null;
}

function hash(s: string) {
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(x);
}

/** Who a booking is with: the person chosen at the desk, else a steady pick among those working then. */
export function staffFor(order: Order, salon: Salon) {
  const chosen = salon.assigned[order.id];
  if (chosen && salon.people.some((p) => p.id === chosen)) return chosen;
  const at = order.slot ?? order.createdAt;
  const m = istMinutes(at);
  const working = salon.people.filter((p) => {
    const h = hoursOn(p, at);
    return h && m >= h.start && m < h.end;
  });
  const pool = working.length ? working : salon.people;
  return pool.length ? pool[hash(order.id) % pool.length].id : "";
}

export function bookings(world: World) {
  return Object.values(world.orders).filter((o) => o.shopId === SALON_SHOP && o.status !== "CANCELLED");
}

export function serviceMinutes(world: World, order: Order) {
  return order.lines.reduce((s, l) => s + (world.items[l.itemId]?.minutes ?? 30) * l.qty, 0) || 30;
}

export const serviceName = (order: Order) => order.lines.map((l) => l.name).join(", ");
