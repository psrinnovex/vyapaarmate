import { inIndia, mapLinkOf, parsePin, type LatLng } from "@/features/geo";

/**
 * Short Google Maps links (maps.app.goo.gl, goo.gl/maps) hold no numbers: the place is wherever the
 * link opens. The server follows the link one redirect at a time, only through Google's own map
 * addresses, and reads the pin from where it lands: the address itself, or, for a place named only
 * by its name, the place's page.
 */

export type Get = (url: string, init: RequestInit) => Promise<Response>;

const HOPS = 6;
const PAGE_LIMIT = 4 * 1024 * 1024;

/** A redirect target the server may ask next: https, a Google map address or Google's consent page. */
function nextHop(location: string, from: URL): URL | null {
  let url: URL;
  try {
    url = new URL(location, from);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.hostname === "consent.google.com") return url;
  return mapLinkOf(url.href);
}

/** The pin in what a link opened, or null. */
export async function resolveMapLink(text: string, get: Get = fetch): Promise<LatLng | null> {
  let url = mapLinkOf(text);
  if (!url || url.protocol !== "https:") return null;
  try {
    for (let hop = 0; hop < HOPS; hop++) {
      const direct = parsePin(url.href);
      if (direct) return direct;
      // Outside India Google may ask for cookie consent first; the place is in its continue address.
      if (url.hostname === "consent.google.com") {
        const going = url.searchParams.get("continue");
        url = going ? nextHop(going, url) : null;
        if (!url) return null;
        continue;
      }
      const response = await get(url.href, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
        headers: { accept: "text/html", "accept-language": "en-IN,en;q=0.8" }
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        url = location ? nextHop(location, url) : null;
        if (!url) return null;
        continue;
      }
      if (!response.ok) return null;
      return pinInPage(await readSome(response));
    }
  } catch {
    // A link that times out or fails gives no pin; the owner can still use "I'm at the shop now".
  }
  return null;
}

/** The start of a page, up to PAGE_LIMIT characters, so a huge answer can't fill the server's memory. */
async function readSome(response: Response) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (text.length < PAGE_LIMIT) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  void reader.cancel().catch(() => undefined);
  return text;
}

/**
 * The pin on a Google Maps place page: the place's own numbers (!3d…!4d…) when the page has them,
 * then the middle of the map it shows (the preview image's centre, or the first view it opens at).
 */
export function pinInPage(html: string): LatLng | null {
  const exact = html.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  const centre = html.match(/staticmap\?center=(-?\d{1,2}\.\d+)(?:%2C|,)(-?\d{1,3}\.\d+)/);
  const view = html.match(/APP_INITIALIZATION_STATE=\[\[\[-?\d+(?:\.\d+)?,(-?\d{1,3}\.\d+),(-?\d{1,2}\.\d+)\]/);
  const found = [
    exact && { lat: Number(exact[1]), lng: Number(exact[2]) },
    centre && { lat: Number(centre[1]), lng: Number(centre[2]) },
    view && { lat: Number(view[2]), lng: Number(view[1]) }
  ];
  for (const p of found) if (p && inIndia(p)) return { lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 };
  return null;
}
