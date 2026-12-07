import { IST_OFFSET_MS } from "@shared/sync/model";
import { count, inr } from "@shared/sync/format";

/**
 * Mitra's words for days, hours and ranges. Pure and built by hand (not Intl), so a phone and the
 * website say the same thing for the same data, always in Asia/Kolkata.
 */

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAYS_TWO = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
export const WEEKDAYS_TE = ["ఆదివారం", "సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం"] as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-11-28" -> the day's parts (weekday 0 = Sunday). */
export function dayParts(day: string) {
  const m = DAY.exec(day);
  if (!m) throw new Error(`Not a day: ${day}`);
  const at = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(at);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay() };
}

export const weekdayOf = (day: string) => dayParts(day).weekday;

/** The day `n` days after `day` ("2026-11-30" + 1 = "2026-12-01"). */
export function addDays(day: string, n: number) {
  const { year, month, date } = dayParts(day);
  return new Date(Date.UTC(year, month, date + n)).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b`. */
export function daysBetween(a: string, b: string) {
  const pa = dayParts(a);
  const pb = dayParts(b);
  return Math.round((Date.UTC(pb.year, pb.month, pb.date) - Date.UTC(pa.year, pa.month, pa.date)) / 86_400_000);
}

/** Time of day in India for an instant: hours and minutes. */
export function istClock(at: number) {
  const d = new Date(at + IST_OFFSET_MS);
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}

/** "Saturday 28 November" */
export const longDate = (day: string) => {
  const p = dayParts(day);
  return `${WEEKDAYS[p.weekday]} ${p.date} ${MONTHS[p.month]}`;
};

/** "28 Nov" */
export const shortDate = (day: string) => {
  const p = dayParts(day);
  return `${p.date} ${MONTHS_SHORT[p.month]}`;
};

/** "23 to 29 November", or "30 November to 6 December" across months. */
export function rangeLong(from: string, to: string) {
  const a = dayParts(from);
  const b = dayParts(to);
  return a.month === b.month ? `${a.date} to ${b.date} ${MONTHS[b.month]}` : `${a.date} ${MONTHS[a.month]} to ${b.date} ${MONTHS[b.month]}`;
}

/** "30 Nov to 6 Dec" */
export const rangeShort = (from: string, to: string) => `${shortDate(from)} to ${shortDate(to)}`;

/** 7 -> "7 am", 12 -> "12 pm", 19 -> "7 pm". */
export function hourWord(h: number) {
  const hh = ((h % 24) + 24) % 24;
  return `${hh % 12 || 12} ${hh < 12 ? "am" : "pm"}`;
}

/** 19 -> "7": the hour as the boards label bars. */
export const hourNum = (h: number) => String((((h % 24) + 24) % 24) % 12 || 12);

/** From hour `a` to hour `b`: "7 to 9 am", "11 am to 1 pm". */
export function hourSpan(a: number, b: number) {
  const am = (h: number) => ((h % 24) + 24) % 24 < 12;
  return am(a) === am(b) ? `${hourNum(a)} to ${hourWord(b)}` : `${hourWord(a)} to ${hourWord(b)}`;
}

/** "5:45 am" */
export function clockWord(hour: number, minute = 0) {
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

const whole = (n: number) => count(Math.round(n));

/** "95 to 115" */
export const rangeWords = (r: { low: number; high: number }) => `${whole(r.low)} to ${whole(r.high)}`;

/** "₹13,500 to ₹16,000" */
export const moneyRange = (low: number, high: number) => `${inr(low)} to ${inr(high)}`;

/** A share as people say it: 0.9 -> "9 in 10", 0.04 -> "1 in 25". */
export function share(part: number) {
  if (part >= 0.095) return `${Math.max(1, Math.min(10, Math.round(part * 10)))} in 10`;
  if (part <= 0) return "none";
  return `1 in ${Math.round(1 / part)}`;
}

/** "a", "a and b", "a, b and c" */
export function listWords(items: string[]) {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "1 regular", "3 regulars" */
export const plural = (n: number, one: string, many = `${one}s`) => `${whole(n)} ${n === 1 ? one : many}`;

/** Rounds money in paise to a step of rupees: down, up or nearest. */
export function roundRupees(paise: number, step: number, how: "down" | "up" | "near" = "near") {
  const unit = step * 100;
  const f = how === "down" ? Math.floor : how === "up" ? Math.ceil : Math.round;
  return f(paise / unit) * unit;
}

/** Sentence case for an item name inside a sentence: "Masala dosa" -> "masala dosa" (keeps "ABC"). */
export const lower = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);

/** "Masala dosa" stays; "masala dosa" -> "Masala dosa". */
export const upper = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

/** Sentences joined with spaces; a lone sentence drops its period (one-sentence strings end without one). */
export function oneLine(parts: string[]) {
  const kept = parts.filter(Boolean);
  const text = kept.join(" ");
  return kept.length === 1 && (text.match(/\. /g) ?? []).length === 0 ? text.replace(/\.$/, "") : text;
}
