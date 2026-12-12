/**
 * Opening hours: the shop keeps them as words ("6:30 am to 11:30 am, 5:30 pm to 10:00 pm") that
 * customers read and the order screens parse. Pickers work in 24-hour "HH:MM", so these turn one
 * into the other. Older hand-typed hours ("6:30 to 11:30 am", "12 noon") still open in a picker.
 */

import { closedOn, IST_OFFSET_MS, type Shop } from "./sync/model";

const pad = (n: number) => String(n).padStart(2, "0");

/** "6:30 am", "10 pm", "12 noon" as "HH:MM"; `period` fills in a missing am/pm. Empty when unreadable. */
export function timeOf(text: string, period?: "am" | "pm"): string {
  const m = text.trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|noon|midnight)?$/);
  if (!m) return "";
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return "";
  const word = m[3]?.replace(/\./g, "") ?? (h > 12 ? "" : period);
  if (word === "noon") return h === 12 ? `12:${pad(min)}` : "";
  if (word === "midnight") return h === 12 ? `00:${pad(min)}` : "";
  if (!word) return h > 12 ? `${pad(h)}:${pad(min)}` : "";
  if (h === 0 || h > 12) return "";
  return `${pad((h % 12) + (word === "pm" ? 12 : 0))}:${pad(min)}`;
}

const periodOf = (text: string): "am" | "pm" | undefined => {
  const t = text.toLowerCase();
  if (/(pm|p\.m\.|noon)\s*$/.test(t)) return "pm";
  if (/(am|a\.m\.|midnight)\s*$/.test(t)) return "am";
  return undefined;
};

/** Each "from to to" part of a shop's hours as ["HH:MM", "HH:MM"]; parts that don't read are left out. */
export function rangesOf(hours: string): [string, string][] {
  const out: [string, string][] = [];
  for (const part of hours.split(",")) {
    const [a, b] = part.split(/\s+to\s+/i);
    if (!a || !b) continue;
    const close = timeOf(b);
    if (!close) continue;
    let open = timeOf(a, periodOf(b));
    // "11 to 2 pm": a start after the close means it was before noon
    if (open && !periodOf(a) && open > close) open = timeOf(a, "am");
    if (open) out.push([open, close]);
  }
  return out;
}

/** "HH:MM" as customers read it: "6:30 am", "12:00 pm". */
export function spoken(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
}

/** Picked ranges as the shop's hours; a range with an empty end is left out. */
export function hoursText(ranges: [string, string][]) {
  return ranges
    .filter(([a, b]) => a && b)
    .map(([a, b]) => `${spoken(a)} to ${spoken(b)}`)
    .join(", ");
}

/** The hours a shop keeps on the India day of `at`: "" when it is shut that day (holiday, closed Sunday). */
export function dayHours(shop: Pick<Shop, "hours" | "hoursSun" | "holidays">, at: number) {
  if (closedOn(shop, at)) return "";
  const sunday = new Date(at + IST_OFFSET_MS).getUTCDay() === 0;
  return sunday && shop.hoursSun?.trim() ? shop.hoursSun : shop.hours;
}
