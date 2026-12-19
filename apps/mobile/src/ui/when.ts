/**
 * Days and clock times as the pickers hand them over: a time "HH:MM" (24-hour) and a day
 * "YYYY-MM-DD", both read as India's wall clock. The system pickers work with Date objects on the
 * phone's own clock, so these move between the two by the clock's parts, with no time-zone sums.
 */

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const isTime = (time: string) => /^\d{2}:\d{2}$/.test(time);
const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day);

/** Where a time picker starts for "HH:MM": today at that time on the phone's clock (`fallback` when empty). */
export function timeToDate(time: string, fallback = "09:00"): Date {
  const [h, m] = (isTime(time) ? time : fallback).split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

/** The time a picker chose, as "HH:MM". */
export const dateToTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Where a date picker starts for "YYYY-MM-DD": noon that day on the phone's clock (`fallback`, else today, when empty). */
export function dayToDate(day: string, fallback?: string): Date {
  const use = isDay(day) ? day : fallback && isDay(fallback) ? fallback : null;
  if (!use) {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    return today;
  }
  const [y, m, d] = use.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/** The day a picker chose, as "YYYY-MM-DD". */
export const dateToDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "Thu, 24 Dec 2026", or "24 Dec" when `short`; empty for no day. */
export function dayWords(day: string, short = false) {
  if (!isDay(day)) return "";
  const [y, m, d] = day.split("-").map(Number);
  if (short) return `${d} ${MONTHS[m - 1]}`;
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${MONTHS[m - 1]} ${y}`;
}

/** "03/2028" for a month (1 to 12) and a year, as a licence's expiry is kept. */
export const monthText = (month: number, year: number) => `${pad(month)}/${year}`;

/** The month and year in "03/2028" or "Valid to 03/2028"; null when there is none. */
export function monthOf(text: string): { month: number; year: number } | null {
  const m = text.match(/(\d{1,2})\s*\/\s*(\d{4})/);
  if (!m) return null;
  const month = Number(m[1]);
  return month >= 1 && month <= 12 ? { month, year: Number(m[2]) } : null;
}

/** "March 2028", for a picked month; empty for none. */
export function monthWords(text: string) {
  const m = monthOf(text);
  return m ? `${MONTH_NAMES[m.month - 1]} ${m.year}` : "";
}

/** Month names for a month chooser, January first. */
export const MONTH_SHORT = MONTHS;

/**
 * What is missing or wrong in picked opening hours, or null: closing after opening, and a second
 * part (after a break) that starts once the first has closed. The website's hours field checks the same.
 */
export function hoursProblem(ranges: [string, string][], required = true): string | null {
  const [first, second] = ranges;
  const [a, b] = first ?? ["", ""];
  if (!a && !b) return required ? "Choose the opening and closing times" : null;
  if (!a) return "Choose the opening time";
  if (!b) return "Choose the closing time";
  if (b <= a) return "Closing time is after the opening time";
  if (second && (second[0] || second[1])) {
    if (!second[0] || !second[1]) return "Choose both times after the break, or remove them";
    if (second[0] < b) return "The hours after the break start after the first closing time";
    if (second[1] <= second[0]) return "Closing time is after the opening time";
  }
  return null;
}
