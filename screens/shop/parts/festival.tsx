"use client";

import { artPath, closedLine, festivalFor, festivalTitle, SEE_KIND, type Festival } from "@/features/festivals";
import { istStart } from "@/features/platform";
import { usePlatform } from "@/features/platform-live";
import { demoDocument } from "@/features/sync/demo-scope";
import { closedOn, type Shop, type ShopKind } from "@/features/sync/model";

/** What customers read about a festival: its day, the team's line, who is closed and the shops to look at. */
export function FestivalCard({ festival, now, closed = "", onSee }: { festival: Pick<Festival, "name" | "day" | "art" | "customers">; now: number; closed?: string; onSee?: (kind: ShopKind) => void }) {
  const said = festival.customers;
  if (!said) return null;
  const kind = said.kind;
  return (
    <section className="panel" aria-label={festival.name} style={{ display: "flex", gap: 12, padding: "14px 16px", alignItems: "center" }}>
      <img src={artPath(festival.art)} alt="" width={56} height={56} style={{ width: 56, height: 56, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <h2 className="d" style={{ fontSize: 20, lineHeight: 1.2 }}>
          {festivalTitle(festival, now)}
        </h2>
        <p style={{ fontSize: 14, lineHeight: 1.45, marginTop: 4 }}>{said.text}</p>
        {closed && (
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.45, marginTop: 4 }}>
            {closed}
          </p>
        )}
        {kind && onSee && (
          <button type="button" className="btn out sm" style={{ marginTop: 10 }} onClick={() => onSee(kind)}>
            {SEE_KIND[kind]}
          </button>
        )}
      </div>
    </section>
  );
}

/** The festival on now, above the shops near this customer. `see` shows a kind of shop, for the kinds there are. */
export function FestivalNow({ shops, now, see }: { shops: Shop[]; now: number; see: (kind: ShopKind) => void }) {
  const facts = usePlatform();
  // Nothing until the page loads: a saved page can be older than the festival, or outlive it.
  const festival = now ? festivalFor("customer", now, facts) : null;
  if (!festival || demoDocument) return null;
  const kind = festival.customers?.kind;
  const today = festival.day === istStart(now);
  const closed = festival.day >= istStart(now) ? closedLine(shops.filter((s) => closedOn(s, festival.day)).map((s) => s.name), today) : "";
  return (
    <div style={{ marginTop: 12 }}>
      <FestivalCard festival={festival} now={now} closed={closed} onSee={kind && shops.some((s) => s.kind === kind) ? see : undefined} />
    </div>
  );
}
