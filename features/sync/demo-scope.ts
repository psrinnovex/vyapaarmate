/**
 * The demo lives on the same site under /demo: /demo/console is the owner's console and
 * /demo/s/sri-sai-tiffins a customer's shop page, the same screens as the real ones but on sample
 * data inside this browser. Nothing there reaches the database, sign-in or payments.
 *
 * A page that opens under /demo/ is a demo page until the visitor leaves: its links stay under
 * /demo, and a link to any other page (pricing, registration) loads that page fresh, as a real one.
 * Real pages never run on sample data, and demo pages never on real data.
 *
 * The demo copies of the routes are generated under app/(demo)/demo by scripts/demo-routes.ts.
 */

export const DEMO = "/demo";

/** The parts of the site the demo has a copy of (scripts/demo-routes.ts mirrors exactly these) */
const AREAS = ["/console", "/s/", "/shops", "/cart", "/checkout", "/o/", "/me", "/booking/", "/signin", "/signup", "/legal", "/offline"];

/** A page inside the demo, such as /demo/console */
export const isDemoPath = (path: string) => path.startsWith(`${DEMO}/`);

/** A real page that has a demo copy, such as /console/orders */
export function inDemoArea(path: string) {
  return AREAS.some((area) => (area.endsWith("/") ? path.startsWith(area) && path.length > area.length : path === area || path.startsWith(`${area}/`)));
}

/** Set when this page loads: true for a page opened under /demo/, for as long as it stays open */
export const demoDocument = typeof window !== "undefined" && typeof window.location?.pathname === "string" && isDemoPath(window.location.pathname);

/**
 * Where a link goes from this page. `href` is the address to use; `reload` says it must load as
 * a fresh page, because it crosses between the demo and the real site.
 */
export function routeFor(href: string, inDemo = demoDocument): { href: string; reload: boolean } {
  if (!href.startsWith("/") || href.startsWith("//")) return { href, reload: false };
  const path = href.split(/[?#]/)[0];
  if (inDemo) {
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

/** The address a screen compares against: a demo page reads as the real page it copies */
export const realPath = (path: string) => (isDemoPath(path) ? path.slice(DEMO.length) : path);
