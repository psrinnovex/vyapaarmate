/**
 * The demo lives on the same site under /demo: /demo/console is the owner's console and
 * /demo/s/sri-sai-tiffins a customer's shop page, the same screens as the real ones but on sample
 * data inside this browser. Nothing there reaches the database, sign-in or payments.
 *
 * A page that opens under /demo/ is a demo page until the visitor leaves: its links stay under
 * /demo, and a link to any other page (pricing, the home page) loads that page fresh, as a real one.
 * Real pages never run on sample data, and demo pages never on real data.
 *
 * The demo has no sign-in: its visitor is already signed in as a sample customer and as the sample
 * shop's owner. A link to signing in, a new account or registering a shop shows a short note there
 * instead of opening the page.
 *
 * The demo copies of the routes are generated under app/(demo)/demo by scripts/demo-routes.mjs.
 */

export const DEMO = "/demo";

/** The parts of the site the demo has a copy of, less the account pages (scripts/demo-routes.mjs mirrors exactly these) */
const AREAS = ["/console", "/s/", "/shops", "/cart", "/checkout", "/o/", "/me", "/booking/", "/legal", "/offline"];

/**
 * Pages for an account of one's own, each with the note a demo page shows instead of opening it.
 * The first that matches is used, so /join/pay comes before /join.
 */
const ACCOUNT_PAGES: [page: string, note: string][] = [
  ["/console/sign-in", "No sign-in in the demo, you're already signed in as the sample owner"],
  ["/signin", "No sign-in in the demo, you're already signed in as a sample customer"],
  ["/signup", "No new accounts in the demo, you're already signed in as a sample customer"],
  ["/reset-password", "No sign-in in the demo, you're already signed in as a sample customer"],
  ["/me/delete", "No account deletion in the demo, it runs on sample data only"],
  ["/join/pay", "No plan payments in the demo, it runs on sample data only"],
  ["/join", "No shop registration in the demo, it runs on sample data only"]
];

/** What a demo page shows instead of signing out */
export const SIGN_OUT_NOTE = "No sign-out in the demo, it runs on sample data only";

const under = (path: string, page: string) => path === page || path.startsWith(`${page}/`);

/** A page inside the demo, such as /demo/console */
export const isDemoPath = (path: string) => path.startsWith(`${DEMO}/`);

/** The address a screen compares against: a demo page reads as the real page it copies */
export const realPath = (path: string) => (isDemoPath(path) ? path.slice(DEMO.length) : path);

/** The note a demo page shows instead of opening this account page; null for every other page */
export const accountNote = (path: string) => ACCOUNT_PAGES.find(([page]) => under(realPath(path), page))?.[1] ?? null;

/** A real page that has a demo copy, such as /console/orders */
export function inDemoArea(path: string) {
  if (accountNote(path)) return false;
  return AREAS.some((area) => (area.endsWith("/") ? path.startsWith(area) && path.length > area.length : under(path, area)));
}

/** Set when this page loads: true for a page opened under /demo/, for as long as it stays open */
export const demoDocument = typeof window !== "undefined" && typeof window.location?.pathname === "string" && isDemoPath(window.location.pathname);

/**
 * Where a link goes from this page. `href` is the address to use; `reload` says it must load as
 * a fresh page, because it crosses between the demo and the real site. On a demo page, `note` is
 * set for an account page: the link shows it and stays on the page.
 */
export function routeFor(href: string, inDemo = demoDocument): { href: string; reload: boolean; note?: string } {
  if (!href.startsWith("/") || href.startsWith("//")) return { href, reload: false };
  const path = href.split(/[?#]/)[0];
  if (inDemo) {
    const note = accountNote(path);
    if (note) return { href, reload: false, note };
    if (isDemoPath(path) || path === DEMO) return { href, reload: false };
    if (inDemoArea(path)) return { href: `${DEMO}${href}`, reload: false };
    return { href, reload: true };
  }
  return { href, reload: isDemoPath(path) };
}

/**
 * A browser storage key for this page's side. Demo pages keep their own copy of carts, drafts and
 * settings, so trying the demo never changes what the real pages kept in this browser.
 */
export const localKey = (key: string) => (demoDocument ? `demo:${key}` : key);
