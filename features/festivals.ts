/**
 * The app icon and the festivals the VyapaarMate team plans from the team console (Icon and festivals).
 * Each app has an everyday icon, and a festival can bring its own icon, a line for customers and a line
 * for businesses, for some days in India time; it starts and ends by itself. Shared by the server
 * (server/admin/look.ts), the website and the phone apps, which read it with the rest of what the team
 * sets (features/platform.ts). docs/festivals.md says how it works and where the dates come from.
 */

import themes from "./festival-icons.json";
import { parseRef } from "./media/ref";
import { istStart, platformFacts, type AppName, type PlatformFacts } from "./platform";
import type { ShopKind } from "./sync/model";

const DAY = 86_400_000;

/** Every festival's theme: its own app icon for each app, and the object its card shows (features/festival-icons.json). */
export type ReadyArt = keyof typeof themes;
export const READY_ART = Object.keys(themes) as ReadyArt[];
export const themeName = (key: ReadyArt) => themes[key].name;
export const isReadyArt = (value: unknown): value is ReadyArt => typeof value === "string" && Object.hasOwn(themes, value);

export interface Festival {
  id: string;
  name: string;
  /** 00:00 in India on the festival day. */
  day: number;
  /** The icon and the customers' card are shown from this 00:00 in India until that one. */
  from: number;
  until: number;
  /** Businesses are told this many days before the day, so they can get ready. */
  prepare: number;
  /** Its theme: the picture on its card. */
  art: ReadyArt;
  /** A theme's icon or an uploaded image; null keeps the everyday icon. */
  icons: Record<AppName, string | null>;
  /** The customers' card, with the kind of shop its button opens; null: customers are told nothing. */
  customers: { text: string; kind: ShopKind | null } | null;
  /** The businesses' card; null: businesses are told nothing. */
  businesses: { text: string } | null;
}

// ---------------------------------------------------------------- what shows now

export const startsFor = (festival: Festival, app: AppName) => (app === "business" ? Math.min(festival.from, festival.day - festival.prepare * DAY) : festival.from);

/** Businesses are done with it when the day ends; customers may see it for longer. */
const endsFor = (festival: Festival, app: AppName) => (app === "business" ? festival.day + DAY : festival.until);

/** Of festivals on at the same time: the next one to come, and when all have passed the latest. */
function nearest(list: Festival[], now: number): Festival | null {
  const today = istStart(now);
  const ahead = list.filter((f) => f.day >= today);
  if (ahead.length) return ahead.reduce((a, b) => (b.day < a.day ? b : a));
  return list.length ? list.reduce((a, b) => (b.day > a.day ? b : a)) : null;
}

/** The festival this app's people are told about now, or null. */
export function festivalFor(app: AppName, now: number, from: PlatformFacts = platformFacts()): Festival | null {
  return nearest(from.festivals.filter((f) => (app === "business" ? f.businesses : f.customers) && startsFor(f, app) <= now && now < endsFor(f, app)), now);
}

/** The festival whose icon this app shows now, or null. */
export const iconFestival = (app: AppName, now: number, from: PlatformFacts = platformFacts()) => nearest(from.festivals.filter((f) => f.icons[app] && f.from <= now && now < f.until), now);

/** The icon this app shows now: the festival's, else the everyday one; null is VyapaarMate's own. */
export const iconFor = (app: AppName, now: number, from: PlatformFacts = platformFacts()): string | null => iconFestival(app, now, from)?.icons[app] ?? from.icons[app];

/** How far ahead pages and apps are told, so a phone that was offline still starts and ends on time. */
const AHEAD = 45 * DAY;
export const soonFestivals = (list: Festival[], now: number) => list.filter((f) => f.until > now && Math.min(startsFor(f, "business"), f.from) < now + AHEAD);

export type IconSize = 192 | 512 | "mask";

/** Where an icon's picture is, from the website's root. "mask" is for launchers that cut it to a circle; themes come in one size. */
export function iconPath(app: AppName, icon: string | null, size: IconSize = 192) {
  if (parseRef(icon)) return `/api/v2/icon/${icon}/${size}.png`;
  if (isReadyArt(icon)) return `/icons/festival/${app}/${icon}.png`;
  if (app === "business") return "/icons/icon-business-192.png";
  return size === "mask" ? "/icons/icon-maskable-512.png" : `/icons/icon-${size}.png`;
}

/** The object a festival's card shows. */
export const artPath = (key: ReadyArt) => `/icons/festival/art/${key}.png`;

// ---------------------------------------------------------------- words

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
/** "Friday 29 October" */
export function festivalDay(at: number) {
  const parts = Object.fromEntries(dayFmt.formatToParts(at).map((p) => [p.type, p.value]));
  return `${parts.weekday} ${parts.day} ${parts.month}`;
}
/** A card's title: "Deepavali, Friday 29 October", or that it is today or tomorrow. */
export function festivalTitle(festival: Pick<Festival, "name" | "day">, now: number) {
  const away = Math.round((festival.day - istStart(now)) / DAY);
  return `${festival.name}, ${away === 0 ? "today" : away === 1 ? "tomorrow" : festivalDay(festival.day)}`;
}

/** The day as rows and date fields keep it: "2027-10-29". */
export const festivalDate = (at: number) => new Date(at + 330 * 60_000).toISOString().slice(0, 10);
export const dayStart = (date: string) => Date.parse(`${date}T00:00:00+05:30`);

/** An offer code to start from, 4 to 12 letters: "DEEPAVALI". */
export function festivalCode(festival: Pick<Festival, "name" | "day">) {
  const letters = festival.name.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 12);
  return letters.length >= 4 ? letters : `${letters || "FEST"}${festivalDate(festival.day).slice(8)}`;
}

/** A WhatsApp message to start from; the business writes its own offer into it. */
export const festivalMessage = (festival: Pick<Festival, "name" | "day">) => `${festival.name} is on ${festivalDay(festival.day)}. Order early, so your order is ready in time.`;

/** What a card's button says for the kind of shop it opens. */
export const SEE_KIND: Record<ShopKind, string> = { bakery: "See bakeries", kirana: "See kirana shops", tiffin: "See tiffins", kitchen: "See kitchens", salon: "See salons", clinic: "See clinics" };

/** "Sri Sai Tiffins, Glow Salon and 2 more are closed that day"; "" when every shop nearby is open. */
export function closedLine(names: string[], today: boolean) {
  if (!names.length) return "";
  const shown = names.slice(0, 2);
  const more = names.length - shown.length;
  const who = more ? `${shown.join(", ")} and ${more} more` : shown.join(" and ");
  return `${who} ${names.length === 1 ? "is" : "are"} closed ${today ? "today" : "that day"}`;
}

// ---------------------------------------------------------------- what the team may save

export const FESTIVAL_LIMITS = { name: 40, text: 160, days: 30, prepare: 21, planned: 60 };

/** Whether an icon is one that can be saved: a theme's, an uploaded one, or none. */
export const iconKnown = (icon: string | null) => icon === null || isReadyArt(icon) || parseRef(icon) !== null;

export function festivalProblem(festival: Omit<Festival, "id">, now: number): string | null {
  const { name, day, from, until, prepare, icons, customers, businesses } = festival;
  if (name.trim().length < 2) return "Write the festival's name";
  if (name.trim().length > FESTIVAL_LIMITS.name) return `Keep the name under ${FESTIVAL_LIMITS.name} letters`;
  if (![day, from, until].every((at) => Number.isFinite(at) && istStart(at) === at)) return "Choose the days again";
  if (until <= now) return "These days have passed. Choose days still to come";
  if (day > now + 400 * DAY) return "Choose a day within the next year";
  if (from > day) return "It starts on the festival day or before it";
  if (until <= day) return "It ends on the festival day or after it";
  if (until - from > FESTIVAL_LIMITS.days * DAY) return `It can stay for ${FESTIVAL_LIMITS.days} days at most`;
  if (!Number.isInteger(prepare) || prepare < 0 || prepare > FESTIVAL_LIMITS.prepare) return `Tell businesses 0 to ${FESTIVAL_LIMITS.prepare} days before`;
  if (!isReadyArt(festival.art)) return "Choose a picture for its card";
  if (!iconKnown(icons.customer) || !iconKnown(icons.business)) return "Choose the icon again";
  for (const [who, said] of [["customers", customers], ["businesses", businesses]] as const) {
    if (!said) continue;
    if (said.text.trim().length < 10) return `Write what ${who} are told`;
    if (said.text.trim().length > FESTIVAL_LIMITS.text) return `Keep what ${who} are told under ${FESTIVAL_LIMITS.text} letters`;
  }
  if (!customers && !businesses && !icons.customer && !icons.business) return "Choose an icon, or tell customers or businesses something";
  return null;
}

// ---------------------------------------------------------------- the ready calendar

export interface ReadyFestival {
  /** Its theme, which gives it its name and its icons. */
  art: ReadyArt;
  /** The day in India, or the first of `days`. */
  date: string;
  days?: number;
  /** Set by the moon and announced a day or two before, so the team checks it. */
  moon?: true;
  /** Kept mostly in one part of India: planned on its own, not with the rest of the year. */
  where?: string;
  /** Days before that customers are told, and businesses. */
  before: number;
  prepare: number;
  customers: { text: string; kind: ShopKind | null };
  businesses: string;
}

const EARLY = "Shops are busy before the day, so order a day or two early";
const HOURS = "Many shops change their hours that day, so check before you go";
const SWEETS = "Order sweets a day or two early, before shops get busy";
const CAKES = "Order cakes a day or two early, before shops get busy";
const POOJA = "Order what you need for the pooja early, before shops get busy";
const READY = "Mark whether you are open that day, so customers don't order when you are closed";
const MOON = "The day depends on the moon";

/**
 * 2027, from the central government's holiday list (DoPT, 16 July 2026), Andhra Pradesh's and
 * Karnataka's, and the lunar days checked by calculation (docs/festivals.md). The team can change a day
 * when it plans the festival; next year's are added here.
 */
export const READY_FESTIVALS: readonly ReadyFestival[] = [
  { art: "new-year", date: "2027-01-01", before: 3, prepare: 7, customers: { text: CAKES, kind: "bakery" }, businesses: `Customers order cakes and food for the evening of 31 December. ${READY}.` },
  { art: "bhogi", date: "2027-01-14", before: 1, prepare: 7, where: "Andhra Pradesh, Telangana and Punjab", customers: { text: EARLY, kind: "kirana" }, businesses: READY },
  { art: "sankranti", date: "2027-01-15", before: 4, prepare: 10, customers: { text: EARLY, kind: "kirana" }, businesses: `Customers stock up on groceries and sweets this week. ${READY}.` },
  { art: "pongal", date: "2027-01-15", before: 4, prepare: 10, where: "Tamil Nadu", customers: { text: EARLY, kind: "kirana" }, businesses: `Customers stock up on groceries this week. ${READY}.` },
  { art: "republic-day", date: "2027-01-26", before: 1, prepare: 5, customers: { text: HOURS, kind: null }, businesses: READY },
  { art: "valentines", date: "2027-02-14", before: 3, prepare: 7, customers: { text: CAKES, kind: "bakery" }, businesses: "Customers order cakes and book salons for the day, so plan your stock and your people" },
  { art: "shivaratri", date: "2027-03-06", before: 2, prepare: 7, customers: { text: "Order fruit and fasting food early, before shops get busy", kind: "kirana" }, businesses: `Many customers fast that day. ${READY}.` },
  { art: "womens-day", date: "2027-03-08", before: 2, prepare: 7, customers: { text: "Book a salon visit early, before the slots fill", kind: "salon" }, businesses: "Customers book salons and order cakes for the day, so plan your slots and your stock" },
  { art: "ramzan", date: "2027-03-10", moon: true, before: 3, prepare: 10, customers: { text: EARLY, kind: null }, businesses: `${MOON}. ${READY}.` },
  { art: "holi", date: "2027-03-23", before: 3, prepare: 7, customers: { text: SWEETS, kind: "bakery" }, businesses: `Customers order sweets and snacks the day before. ${READY}.` },
  { art: "easter", date: "2027-03-28", before: 3, prepare: 7, customers: { text: CAKES, kind: "bakery" }, businesses: `Good Friday is on 26 March and Easter on 28 March. ${READY}.` },
  { art: "ugadi", date: "2027-04-07", before: 4, prepare: 10, customers: { text: "Order what you need for the pachadi early, before shops get busy", kind: "kirana" }, businesses: `Customers buy groceries and sweets for the new year this week. ${READY}.` },
  { art: "tamil-new-year", date: "2027-04-14", before: 3, prepare: 7, where: "Tamil Nadu", customers: { text: EARLY, kind: "kirana" }, businesses: READY },
  { art: "vaisakhi", date: "2027-04-14", before: 3, prepare: 7, where: "Punjab and north India", customers: { text: SWEETS, kind: "bakery" }, businesses: READY },
  { art: "vishu", date: "2027-04-15", before: 3, prepare: 7, where: "Kerala", customers: { text: "Order what you need for the Vishukkani early, before shops get busy", kind: "kirana" }, businesses: READY },
  { art: "rama-navami", date: "2027-04-15", before: 2, prepare: 7, customers: { text: POOJA, kind: "kirana" }, businesses: READY },
  { art: "mahavir-jayanti", date: "2027-04-19", before: 1, prepare: 5, customers: { text: HOURS, kind: null }, businesses: READY },
  { art: "mothers-day", date: "2027-05-09", before: 3, prepare: 7, customers: { text: CAKES, kind: "bakery" }, businesses: "Customers order cakes and book salons for the day, so plan your stock and your people" },
  { art: "akshaya-tritiya", date: "2027-05-09", before: 2, prepare: 7, customers: { text: POOJA, kind: "kirana" }, businesses: "Customers buy for the pooja a day or two before, so plan your stock" },
  { art: "bakrid", date: "2027-05-17", moon: true, before: 2, prepare: 7, customers: { text: HOURS, kind: null }, businesses: `${MOON}. ${READY}.` },
  { art: "buddha-purnima", date: "2027-05-20", before: 1, prepare: 5, customers: { text: HOURS, kind: null }, businesses: READY },
  { art: "fathers-day", date: "2027-06-20", before: 3, prepare: 7, customers: { text: CAKES, kind: "bakery" }, businesses: "Customers order cakes and meals for the day, so plan your stock" },
  { art: "friendship-day", date: "2027-08-01", before: 2, prepare: 7, customers: { text: CAKES, kind: "bakery" }, businesses: "Friends eat out together that day, so plan your stock and your people" },
  { art: "varalakshmi", date: "2027-08-13", before: 3, prepare: 7, customers: { text: POOJA, kind: "kirana" }, businesses: `Customers buy for the pooja a day or two before. ${READY}.` },
  { art: "independence-day", date: "2027-08-15", before: 1, prepare: 5, customers: { text: HOURS, kind: null }, businesses: READY },
  { art: "milad", date: "2027-08-15", moon: true, before: 1, prepare: 5, customers: { text: HOURS, kind: null }, businesses: `${MOON}. ${READY}.` },
  { art: "raksha-bandhan", date: "2027-08-17", before: 3, prepare: 7, customers: { text: SWEETS, kind: "bakery" }, businesses: `Customers order sweets the day before. ${READY}.` },
  { art: "janmashtami", date: "2027-08-25", before: 2, prepare: 7, customers: { text: POOJA, kind: "kirana" }, businesses: READY },
  { art: "ganesh", date: "2027-09-04", before: 4, prepare: 10, customers: { text: POOJA, kind: "kirana" }, businesses: `Customers buy for the pooja and sweets this week. ${READY}.` },
  { art: "teachers-day", date: "2027-09-05", before: 2, prepare: 5, customers: { text: CAKES, kind: "bakery" }, businesses: "Students order cakes for their teachers, so plan your stock" },
  { art: "onam", date: "2027-09-12", before: 4, prepare: 10, customers: { text: "Order your sadya or groceries early, before shops get busy", kind: "tiffin" }, businesses: `Customers order meals and groceries for the sadya. ${READY}.` },
  { art: "navaratri", date: "2027-09-30", days: 7, before: 2, prepare: 10, customers: { text: "Order fruit and fasting food early in the day", kind: "kirana" }, businesses: "Many customers fast for nine days, so say which of your items suit a fast" },
  { art: "bathukamma", date: "2027-09-30", days: 9, before: 2, prepare: 10, where: "Telangana", customers: { text: EARLY, kind: "kirana" }, businesses: "It runs for nine days to Saddula Bathukamma, so plan your hours for the week" },
  { art: "dasara", date: "2027-10-09", before: 2, prepare: 14, customers: { text: EARLY, kind: null }, businesses: `Durgashtami is on 7 October and Vijaya Dasami on 9 October. ${READY}.` },
  { art: "karwa-chauth", date: "2027-10-18", before: 2, prepare: 7, where: "north India", customers: { text: "Book a salon visit early, before the slots fill", kind: "salon" }, businesses: "Customers book salons in the days before, so open more slots if you can" },
  { art: "dhanteras", date: "2027-10-27", before: 2, prepare: 10, customers: { text: SWEETS, kind: "bakery" }, businesses: "It starts the Deepavali days, so check your stock and your hours for the week" },
  { art: "deepavali", date: "2027-10-29", before: 7, prepare: 14, customers: { text: SWEETS, kind: "bakery" }, businesses: `Customers order sweets and gifts in the week before. ${READY}.` },
  { art: "halloween", date: "2027-10-31", before: 2, prepare: 7, customers: { text: "Order themed cakes and treats a day or two early", kind: "bakery" }, businesses: "Bakeries can try a themed cake or a treat box for the weekend" },
  { art: "rajyotsava", date: "2027-11-01", before: 1, prepare: 5, where: "Karnataka", customers: { text: HOURS, kind: null }, businesses: READY },
  { art: "chhath", date: "2027-11-04", before: 2, prepare: 7, where: "Bihar and north India", customers: { text: "Order fruit and what you need for the pooja early, before shops get busy", kind: "kirana" }, businesses: `Customers buy fruit and sugarcane for the pooja. ${READY}.` },
  { art: "childrens-day", date: "2027-11-14", before: 2, prepare: 5, customers: { text: CAKES, kind: "bakery" }, businesses: "Families order cakes and treats for the day, so plan your stock" },
  { art: "guru-nanak", date: "2027-11-14", before: 1, prepare: 5, customers: { text: HOURS, kind: null }, businesses: READY },
  { art: "christmas", date: "2027-12-25", before: 7, prepare: 14, customers: { text: CAKES, kind: "bakery" }, businesses: `Customers order cakes in the week before. ${READY}.` }
];

/** A festival from the ready calendar as it would be planned, with its own icon on both apps; everything in it can be changed. */
export function plannedFrom(ready: ReadyFestival): Omit<Festival, "id"> {
  const day = dayStart(ready.date);
  return {
    name: themeName(ready.art),
    day,
    from: day - ready.before * DAY,
    until: day + (ready.days ?? 1) * DAY,
    prepare: ready.prepare,
    art: ready.art,
    icons: { customer: ready.art, business: ready.art },
    customers: { ...ready.customers },
    businesses: { text: ready.businesses }
  };
}

/** The ready festivals still to come that are not planned yet: a plan with the same theme within a week counts. */
export const toPlan = (planned: Pick<Festival, "art" | "day">[], now: number) =>
  READY_FESTIVALS.filter((r) => dayStart(r.date) + DAY > now && !planned.some((f) => f.art === r.art && Math.abs(f.day - dayStart(r.date)) <= 7 * DAY));
