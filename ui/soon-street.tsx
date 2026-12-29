"use client";

import "./festival-scene.css";
import "./soon-street.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { areaLabel, QUIET, SOON_LINE, SOON_SHOPS, SOON_STREET, SOON_TITLE } from "@/features/areas";
import { piecePicture, SHUTTER, SIGN, shopPicture, shutterPicture, streetPicture } from "@/features/festival-street";
import { usePlatform } from "@/features/platform-live";
import { JOINTS, personPicture, PINS, ROUNDS, type Layer, type Person } from "@/features/street-people";
import type { ShopKind } from "@/features/sync/model";

const share = (box: { left: number; top: number; width: number; height: number }) => ({ left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` });

/** "Open now HSR Layout, Bengaluru": the areas stand apart from any sentence, so every language reads right. */
export function OpenAreas() {
  return (
    <p className="soon-open">
      <span>Open now</span>
      <b>{areaLabel(usePlatform().served)}</b>
    </p>
  );
}

/** The street under the words. It moves only while it is on the screen (ui/soon-street.css). */
function Scene({ place, title, level: Title, children }: { place: string; title: string; level: "h1" | "h2"; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const watch = new IntersectionObserver(([entry]) => setOn(entry.isIntersecting));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="fest" data-on={on}>
      <img className="fest-street" src={streetPicture(SOON_STREET)} alt="" />
      <div className="fest-words">
        {place && (
          <span className="board" translate="no">
            <span className="en">{place}</span>
          </span>
        )}
        <Title className="d">{title}</Title>
      </div>
      {children}
    </div>
  );
}

/**
 * Where VyapaarMate isn't open yet (features/areas.ts): their street with the shutters down, the
 * shopkeeper waving beside the one that is going up, their area on the signboard, and what they can do. An
 * owner sees their own shop on it.
 */
export function SoonStreet({ who, place, shop, level = "h2", children, note }: { who: "shop" | "customer"; place: string; shop?: { name: string; kind: ShopKind }; level?: "h1" | "h2"; children: ReactNode; note?: ReactNode }) {
  const row = shop ? [{ ...shop, own: true }, ...SOON_SHOPS.filter((one) => one.kind !== shop.kind)] : SOON_SHOPS;
  const ajar = shop ? 0 : 1;
  return (
    <section className="soon">
      <Scene place={place} title={SOON_TITLE} level={level}>
        <ul className="fest-shops" aria-hidden="true">
          {row.map((one, i) => (
            <li key={one.kind}>
              <div className="fest-shop">
                <img src={shopPicture(one.kind, "day")} alt="" />
                <span className="fest-gate" style={share(SHUTTER)}>
                  <span data-ajar={i === ajar || undefined}>
                    <img src={shutterPicture("day")} alt="" />
                  </span>
                </span>
                <span className="fest-sign" style={share(SIGN)}>
                  <span translate={"own" in one ? "no" : undefined}>{one.name}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
        <StreetPerson who="keeper" />
      </Scene>
      <div className="soon-more">
        <p>{SOON_LINE[who]}</p>
        <OpenAreas />
        <div className="soon-do">{children}</div>
        {note && (
          <p className="muted" style={{ fontSize: 14 }}>
            {note}
          </p>
        )}
      </div>
    </section>
  );
}

/** Where we are open and no shop reaches the customer yet: someone looking around, and pins where shops will be. */
export function QuietStreet({ place, children }: { place: string; children: ReactNode }) {
  return (
    <section className="soon">
      <Scene place={place} title={QUIET.none.title} level="h2">
        <div className="soon-pins" aria-hidden="true">
          {PINS.map(({ x, up, size }, i) => (
            <span key={x} style={{ left: `${x * 100}%`, bottom: up, width: size, height: size, animationDelay: `${(i * ROUNDS.pins) / PINS.length - ROUNDS.pins}s` }}>
              <img src={piecePicture("map-pin")} alt="" />
            </span>
          ))}
        </div>
        <StreetPerson who="seeker" />
      </Scene>
      <div className="soon-more">
        <p>{QUIET.none.line}</p>
        <div className="soon-do">{children}</div>
      </div>
    </section>
  );
}

/** One of the clay people (features/street-people.ts), waving or looking around. */
function StreetPerson({ who }: { who: Person }) {
  const layer = (name: Layer, joint?: string) => <img data-part={name} src={personPicture(who, name)} alt="" style={{ transformOrigin: joint }} />;
  return (
    <div className="soon-person" data-who={who} aria-hidden="true" style={{ transformOrigin: JOINTS.feet }}>
      {layer("body")}
      <span data-part="look" style={{ transformOrigin: JOINTS.neck }}>
        {layer("head")}
        {layer("blink")}
        {/* The glass stays in front of her eye, so it turns with her head. */}
        {who === "seeker" && layer("arm")}
      </span>
      {who === "keeper" && layer("arm", JOINTS.shoulder)}
    </div>
  );
}
