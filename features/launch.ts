import { cleanPhone, phonePattern } from "./sync/model";

/**
 * Before launch. Until an Admin opens VyapaarMate (team console, Settings, Launch) the public sees the
 * landing pages, the legal pages and pre-registration; the team and the people it invited use
 * everything. Shared by the server (server/launch.ts), the request proxy (proxy.ts), the website and
 * the phone apps.
 */

export const PRE_REGISTER = "/pre-register";
/** Where someone the team invited signs in while the rest is closed. */
export const INVITED = "/invited";

/** What someone who isn't on the team's list is told on the invitation page. */
export const NOT_INVITED = "That isn't on our invited list. Check it's the one you gave our team, or pre-register and we'll tell you when we open.";

/** What someone who isn't invited is told when they try to sign in or an app asks for data. */
export const NOT_OPEN = "VyapaarMate isn't open yet. Pre-register at vyapaarmate.com/pre-register and we'll tell you when it opens";

// ---------------------------------------------------------------- pages

/** The parts of the website that are the product itself. proxy.ts lists the same in its matcher; a test keeps them the same. */
export const CLOSED_AREAS = ["/console", "/demo", "/join", "/shops", "/s", "/o", "/booking", "/cart", "/checkout", "/me", "/signin", "/signup", "/reset-password", "/pay", "/invoice", "/install"] as const;

/** Inside those, what stays open: the sign-in screens invited people come in by (/checkout/verify takes the code), and the way back from a bank's page. Never /signup: an invited person without an account gets one by signing in with their code. */
const DOORS = ["/signin", "/signin/email", "/checkout/verify", "/reset-password", "/reset-password/new", "/console/sign-in", "/join/verify", "/pay/back"];

const within = (path: string, area: string) => path === area || path.startsWith(`${area}/`);

/** Whether a page is closed before launch. /join opens only from the invitation page, which adds ?invited; its form shows once the server says the person is on the list (screens/site/parts/invite-check.tsx). */
export function closedPage(path: string, query?: URLSearchParams) {
  if (DOORS.includes(path) || (path === "/join" && query?.has("invited"))) return false;
  return CLOSED_AREAS.some((area) => within(path, area));
}

/** Pre-registration, with the choice that fits the page someone was after. */
export const preRegisterFor = (path: string) => `${PRE_REGISTER}?for=${["/console", "/join"].some((area) => within(path, area)) ? "shop" : "customer"}`;

// ---------------------------------------------------------------- the server's API

/** What the v2 API answers for anyone before launch; geo/* because the phone apps' map page carries no sign-in. Everything else needs a signed-in person who may come in. */
const OPEN_API = /^\/api\/v2\/(?:platform|launch|app\/version|i18n|geo\/.+|stats|billing\/founding|ops\/report|intake\/[\w-]+|auth\/.+|account\/delete(?:\/[\w-]+)?|webhooks\/.+|jobs\/.+|media\/file\/.+|icon\/.+)$/;
export const openApi = (path: string) => OPEN_API.test(path);

/** The earlier app's API, which no screen uses now: only callbacks, jobs, deletion and the health check stay. */
const OPEN_OLD_API = /^\/api\/(?:webhooks\/.+|jobs\/.+|account-deletion\/.+|health)$/;
export const closedOldApi = (path: string) => path.startsWith("/api/") && !path.startsWith("/api/v2/") && !OPEN_OLD_API.test(path);

// ---------------------------------------------------------------- who is invited

/** Someone who may use everything before launch, by the phone number or email they sign in with. */
export interface Guest {
  who: string;
  name: string;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/** A phone number or email as it is kept, or null when it is neither. */
export function guestKey(value: string): string | null {
  const text = value.trim();
  if (text.includes("@")) return emailPattern.test(text) && text.length <= 120 ? text.toLowerCase() : null;
  const phone = cleanPhone(text);
  return phonePattern.test(phone) ? phone : null;
}

// ---------------------------------------------------------------- pre-registration

export type PreKind = "shop" | "customer";

/** The kinds of business on the form; the last covers everything else. */
export const PRE_SHOP_KINDS = ["Tiffin centre", "Restaurant or cloud kitchen", "Bakery or sweets", "Kirana or general store", "Salon or parlour", "Clinic", "Another kind"] as const;
/** The same kinds as the shop registration names them. */
export const PRE_KIND_OF: Record<"tiffin" | "restaurant" | "bakery" | "kirana" | "salon" | "clinic" | "other", (typeof PRE_SHOP_KINDS)[number]> = {
  tiffin: "Tiffin centre",
  restaurant: "Restaurant or cloud kitchen",
  bakery: "Bakery or sweets",
  kirana: "Kirana or general store",
  salon: "Salon or parlour",
  clinic: "Clinic",
  other: "Another kind"
};
/** "Benz Circle Road, Vijayawada" from a shop's address: what its form asks as area and town. */
export const townOf = (address: string) =>
  address
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !/^\d{6}$/.test(part))
    .slice(-2)
    .join(", ");

export interface PreRegistration {
  kind: PreKind;
  name: string;
  phone: string;
  email: string;
  shopName: string;
  shopKind: string;
  town: string;
  pin: string;
}
export type PreField = Exclude<keyof PreRegistration, "kind">;

/** What is wrong with one field, or null. The form and the server use the same rules. */
export function preProblem(field: PreField, form: PreRegistration): string | null {
  const value = form[field].trim();
  switch (field) {
    case "name":
      return value.length < 2 ? "Enter your name" : null;
    case "phone":
      return phonePattern.test(cleanPhone(value)) ? null : "Enter a 10-digit mobile number, like 98765 43210";
    case "email":
      return !value || emailPattern.test(value) ? null : "Enter an email like name@example.com, or leave it empty";
    case "shopName":
      return form.kind === "shop" && value.length < 2 ? "Enter your business name" : null;
    case "shopKind":
      return form.kind === "shop" && !(PRE_SHOP_KINDS as readonly string[]).includes(value) ? "Choose the kind of business" : null;
    case "town":
      return value.length < 2 ? "Enter your area and town" : null;
    case "pin":
      return /^[1-9]\d{5}$/.test(value) ? null : "Enter the 6-digit PIN code";
  }
}

export const PRE_FIELDS: PreField[] = ["name", "phone", "email", "shopName", "shopKind", "town", "pin"];

/** Where someone came from, as in ?from=poster; anything else is dropped. */
export const cleanSource = (value: string | null | undefined) => (value && /^[a-z0-9-]{1,24}$/.test(value) ? value : null);

/** Kept at most this long; the privacy notice says the same (features/legal.ts). */
export const PRE_MONTHS = 12;

const opening = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
/** "26 January 2027" for a launch day still to come, or null. */
export const launchDay = (day: number | null, now: number) => (day && day > now ? opening.format(day) : null);
