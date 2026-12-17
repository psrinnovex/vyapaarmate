import { IST_OFFSET_MS, istDay, type Order, type World } from "../sync/model";

/**
 * The salon rules Mitra needs (staff hours, who a booking is with, how long it takes), the same on
 * the website (screens/console/parts/salon.ts) and the business app
 * (apps/mobile/src/screens/business/service-rules.ts). Pure functions.
 */

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];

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

export interface Salon {
  people: Person[];
  assigned: Record<string, string>;
  notes: Record<string, string>;
}

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const istMidnight = (at: number) => Math.floor((at + IST_OFFSET_MS) / 86_400_000) * 86_400_000 - IST_OFFSET_MS;
export const istMinutes = (at: number) => Math.floor((at - istMidnight(at)) / 60_000);
export const dayKey = (at: number): Day => DAYS[(new Date(at + IST_OFFSET_MS).getUTCDay() + 6) % 7];

export function onLeave(person: Person, at: number) {
  const d = istDay(at);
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

export function serviceMinutes(world: World, order: Order) {
  return order.lines.reduce((s, l) => s + (world.items[l.itemId]?.minutes ?? 30) * l.qty, 0) || 30;
}
