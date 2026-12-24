"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { festivalFor, festivalTitle, type ReadyArt } from "@/features/festivals";
import { festivalPrep, withHoliday, type FestivalPrep } from "@/features/festival-prep";
import type { StreetShop } from "@/features/festival-street";
import { istStart } from "@/features/platform";
import { usePlatform } from "@/features/platform-live";
import { useAccount } from "@/features/sync/account";
import { demoDocument, localKey } from "@/features/sync/demo-scope";
import { plural } from "@/features/sync/format";
import type { World } from "@/features/sync/model";
import { useClient } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { FestivalScene } from "@/ui/festival-scene";
import Link from "@/ui/link";
import { Sheet, toast } from "@/ui/vm";
import { COUNTER_SHOP } from "./live";

const HIDDEN = "vm.festival.hidden";
const nothing = () => () => undefined;
const hiddenFestival = () => {
  try {
    return localStorage.getItem(localKey(HIDDEN)) ?? "";
  } catch {
    return "";
  }
};

/** Whether the shop is open that day, in a line. */
export const openLineFor = (prep: Pick<FestivalPrep, "hours" | "closed">, today: boolean) => {
  const day = today ? "today" : "that day";
  if (prep.closed === "sunday") return `Closed ${day}, as on every Sunday`;
  return prep.closed ? `Closed ${day}, customers can't order` : `Open ${day}, ${prep.hours.replace(/ (am|pm)/g, "\u00a0$1")}`;
};

/** A festival coming up, on the counter: the owner's own shop on the street, open or shut on the day. */
export function FestivalStrip({ title, line, art, shop, children }: { title: string; line: string; art: ReadyArt; shop: StreetShop; children?: ReactNode }) {
  return (
    <section aria-label={title}>
      <FestivalScene strip art={art} title={title} text={line} shops={[shop]}>
        {children}
      </FestivalScene>
    </section>
  );
}

function Row({ title, line, children }: { title: string; line: string; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderTop: "1px solid #dfe3dc" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontWeight: 600, fontSize: 15 }}>{title}</p>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>
          {line}
        </p>
      </div>
      {children}
    </div>
  );
}

/**
 * A festival the VyapaarMate team planned, on the owner's counter some days before it: whether the
 * shop is open that day, an offer for it and a WhatsApp message about it, each a tap away and each
 * showing when it is done (features/festival-prep.ts).
 */
export function FestivalPlan({ world, now, style }: { world: World; now: number; style?: React.CSSProperties }) {
  const facts = usePlatform();
  const client = useClient();
  const { account } = useAccount();
  const saved = useSyncExternalStore(nothing, hiddenFestival, () => "");
  const [closed, setClosed] = useState("");
  const [open, setOpen] = useState(false);
  const shop = world.shops[COUNTER_SHOP];
  const festival = now ? festivalFor("business", now, facts) : null;
  // Hours, offers and messages are the owner's to change.
  const owner = syncMode() !== "remote" || account?.role === "owner";
  if (!festival?.businesses || !shop || !owner || demoDocument || saved === festival.id || closed === festival.id) return null;
  const prep = festivalPrep(world, shop, festival, now);
  const title = festivalTitle(festival, now);
  const today = festival.day === istStart(now);
  const hours = openLineFor(prep, today);
  const strip = { title, line: hours, art: festival.art, shop: { id: shop.id, name: shop.name, kind: shop.kind, closed: Boolean(prep.closed) } };

  const mark = (shut: boolean) => {
    const done = client.mutate("shop.update", { shopId: shop.id, patch: { holidays: withHoliday(shop, festival, shut) } });
    if (done.ok) toast(shut ? `Closed on ${festival.name}, customers see it now` : `Open on ${festival.name}, customers see it now`, { tone: "ok" });
    else toast(done.error, { tone: "bad" });
  };
  const hide = () => {
    setOpen(false);
    setClosed(festival.id);
    try {
      localStorage.setItem(localKey(HIDDEN), festival.id);
    } catch {
      // Private window: hidden until the page reloads.
    }
  };

  return (
    <div style={style}>
      <FestivalStrip {...strip}>
        <button type="button" className="btn ink sm" onClick={() => setOpen(true)}>
          Get ready
        </button>
      </FestivalStrip>
      <Sheet open={open} onClose={() => setOpen(false)} label={title} dialog>
        <FestivalStrip {...strip} />
        <p className="muted" style={{ fontSize: 15, lineHeight: 1.5, marginTop: 14 }}>
          {festival.businesses.text}
        </p>
        <div style={{ marginTop: 14, borderBottom: "1px solid #dfe3dc" }}>
          <Row title="Your hours" line={hours}>
            {prep.closed === "sunday" ? (
              <Link className="btn out sm" href="/console/settings" transitionTypes={["nav-forward"]}>
                Change
              </Link>
            ) : (
              <button type="button" className="btn out sm" onClick={() => mark(!prep.closed)}>
                {prep.closed ? "Open" : "Close"} {today ? "today" : "that day"}
              </button>
            )}
          </Row>
          {prep.offer !== null ? (
            <Row title="An offer" line={prep.offer ? `${prep.offer} is on for the day` : "A code customers type at checkout, on until the day"}>
              {prep.offer ? (
                <span className="chip ok">Done</span>
              ) : (
                <Link className="btn out sm" href={`/console/offers/new?festival=${festival.id}`} transitionTypes={["nav-forward"]}>
                  Make an offer
                </Link>
              )}
            </Row>
          ) : (
            shop.kind !== "clinic" && (
              <Row title="An offer" line="Offer codes come with Growth and Pro">
                <Link className="btn ghost sm" href="/console/settings/plan" transitionTypes={["nav-forward"]}>
                  See plans
                </Link>
              </Row>
            )
          )}
          {prep.message && (
            <Row title="A WhatsApp message" line={prep.message.agreed ? `${plural(prep.message.agreed, "customer")} agreed to get your offers` : "No customer has agreed to get your offers yet"}>
              {prep.message.done ? (
                <span className="chip ok">{prep.message.done === "sent" ? "Sent" : "Planned"}</span>
              ) : (
                prep.message.agreed > 0 && (
                  <Link className="btn out sm" href={`/console/campaigns/new?festival=${festival.id}`} transitionTypes={["nav-forward"]}>
                    Write it
                  </Link>
                )
              )}
            </Row>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={hide}>
            Hide from counter
          </button>
          <button type="button" className="btn signal" data-autofocus onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      </Sheet>
    </div>
  );
}
