import { IST_OFFSET_MS, type Paise } from "./model";

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,24,560 with Indian digit grouping; paise shown only when there are some. */
export function inr(paise: Paise) {
  const sign = paise < 0 ? "−" : "";
  const value = Math.abs(paise);
  return `${sign}₹${value % 100 ? exact.format(value / 100) : whole.format(value / 100)}`;
}

/** Short form for tight spaces: ₹1.2 L, ₹45 K. */
export function inrShort(paise: Paise) {
  const rupees = paise / 100;
  if (rupees >= 1_00_00_000) return `₹${(rupees / 1_00_00_000).toFixed(1)} Cr`;
  if (rupees >= 1_00_000) return `₹${(rupees / 1_00_000).toFixed(1)} L`;
  if (rupees >= 10_000) return `₹${Math.round(rupees / 1_000)} K`;
  return inr(paise);
}

const timeFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
const dayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const weekdayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" });

export const time = (at: number) => timeFormat.format(at).replace("AM", "am").replace("PM", "pm");
export const date = (at: number) => dayFormat.format(at);
export const weekday = (at: number) => weekdayFormat.format(at);

export function dayLabel(day: string) {
  const at = Date.parse(`${day}T12:00:00Z`) - IST_OFFSET_MS;
  return `${weekday(at)} ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(at)}`;
}

/** "just now", "4 min ago", "2 hr ago", or the time for older things. */
export function ago(at: number, now: number) {
  if (!now) return time(at);
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 6) return `${hours} hr ago`;
  return time(at);
}

export function phone(digits: string) {
  const d = digits.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : digits;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${whole.format(count)} ${count === 1 ? one : many}`;
}

export function count(value: number) {
  return whole.format(value);
}
