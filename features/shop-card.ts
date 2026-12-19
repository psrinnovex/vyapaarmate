import { inr } from "./sync/format";
import { isService, type Shop } from "./sync/model";

/**
 * What a shop card in a list shows (the customer app's Home and the website's Find a shop): the
 * shop's photos to swipe through, its logo as a badge, and the facts a customer picks a shop by.
 */

/** Photos on a card. A budget phone loads these as they are swiped to, so a card holds a few, not all. */
export const CARD_PHOTOS = 6;

/** The front photo first, then the shop's other photos; each once, never the logo (it is the badge). */
export function cardPhotos(shop: Pick<Shop, "logo" | "cover" | "photos">, max = CARD_PHOTOS): string[] {
  const seen = new Set<string>(shop.logo ? [shop.logo] : []);
  const out: string[] = [];
  for (const id of [shop.cover, ...(shop.photos ?? [])]) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.slice(0, max);
}

/**
 * How a customer can get their order: the shop's ordering rules (B42), as orderTypes reads them in
 * each app, with the delivery fee. Salons and clinics have none; their status line says how they work.
 */
export function waysOf(shop: Shop): string[] {
  if (isService(shop.kind)) return [];
  const ways: string[] = [];
  if (shop.pickup !== false) ways.push("Pickup");
  if (shop.kind === "tiffin" && shop.dineIn !== false) ways.push("Eat here");
  if (shop.delivery) ways.push(shop.deliveryFee > 0 ? `Delivery ${inr(shop.deliveryFee)}` : "Free delivery");
  // The server keeps one way open, so a shop with every way off still takes pickup.
  return ways.length ? ways : ["Pickup"];
}

/** "2.4 km away" for a shop card; nothing when the shop has no pin or the place is unknown. */
export function awayText(km: number | null) {
  if (km === null) return "";
  return km < 1 ? `${Math.max(100, Math.round(km * 10) * 100)} m away` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

/** "Tiffin centre, 1.2 km away", or the area while the distance is unknown: a card is half a phone wide. */
export function placeLine(shop: Shop, km: number | null, kind: string) {
  return `${kind}, ${km === null ? shop.area : awayText(km)}`;
}

/** A shop card's narrowest width (px) at normal text size, and the gap between cards. */
export const CARD_MIN = 148;
export const CARD_GAP = 12;

/**
 * How many shop cards fit side by side in `width` px: one on small phones or with large text, two
 * on phones, three on tablets and computers (whose column is 560 px at most). Two before the width
 * is known. `textScale` is the person's text size (1 is normal); larger text needs wider cards.
 */
export function cardColumns(width: number, textScale = 1) {
  if (width <= 0) return 2;
  const min = CARD_MIN * Math.min(2, Math.max(1, textScale));
  return Math.max(1, Math.min(3, Math.floor((width + CARD_GAP) / (min + CARD_GAP))));
}
