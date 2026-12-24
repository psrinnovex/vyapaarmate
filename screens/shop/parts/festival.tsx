"use client";

import { shopsOnStreet, type StreetShop } from "@/features/festival-street";
import { closedLine, festivalFor, festivalTitle, SEE_KIND, type Festival } from "@/features/festivals";
import { istStart } from "@/features/platform";
import { usePlatform } from "@/features/platform-live";
import { demoDocument } from "@/features/sync/demo-scope";
import { closedOn, type Shop, type ShopKind } from "@/features/sync/model";
import { FestivalScene } from "@/ui/festival-scene";

/** What customers see of a festival: the street near them on its day, the team's line, who is closed and the shops to look at. */
export function FestivalCard({ festival, now, shops, closed = "", onSee }: { festival: Pick<Festival, "name" | "day" | "art" | "customers">; now: number; shops: (StreetShop & { href?: string })[]; closed?: string; onSee?: (kind: ShopKind) => void }) {
  const said = festival.customers;
  if (!said) return null;
  const kind = said.kind;
  const see = kind && onSee;
  return (
    <section className="fest-card" aria-label={festival.name}>
      <FestivalScene art={festival.art} title={festivalTitle(festival, now)} text={said.text} shops={shops} />
      {(closed || see) && (
        <div className="fest-more">
          {closed && <p>{closed}</p>}
          {see && (
            <button type="button" className="btn out sm" onClick={() => onSee(kind)}>
              {SEE_KIND[kind]}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** The festival on now, above the shops near this customer. `see` shows a kind of shop, for the kinds there are. */
export function FestivalNow({ shops, now, href, see }: { shops: Shop[]; now: number; href: (shop: Shop) => string; see: (kind: ShopKind) => void }) {
  const facts = usePlatform();
  // Nothing until the page loads: a saved page can be older than the festival, or outlive it.
  const festival = now ? festivalFor("customer", now, facts) : null;
  if (!festival || demoDocument) return null;
  const kind = festival.customers?.kind ?? null;
  // The street is the festival's own day, and today once that is over.
  const today = istStart(now);
  const day = Math.max(festival.day, today);
  const closed = closedLine(shops.filter((s) => closedOn(s, day)).map((s) => s.name), day === today);
  return (
    <div style={{ marginTop: 12 }}>
      <FestivalCard festival={festival} now={now} shops={shopsOnStreet(shops, day, kind).map((s) => ({ ...s, href: href(shops.find((shop) => shop.id === s.id)!) }))} closed={closed} onSee={kind && shops.some((s) => s.kind === kind) ? see : undefined} />
    </div>
  );
}
