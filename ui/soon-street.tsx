"use client";

import "./festival-scene.css";
import "./soon-street.css";
import type { ReactNode } from "react";
import { cityWords, SOON_LINE, SOON_SHOPS, SOON_STREET, SOON_TITLE } from "@/features/cities";
import { SHUTTER, SIGN, shopPicture, shutterPicture, streetPicture } from "@/features/festival-street";
import { usePlatform } from "@/features/platform-live";
import type { ShopKind } from "@/features/sync/model";

const share = (box: { left: number; top: number; width: number; height: number }) => ({ left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` });

/** "Open now Bengaluru": the cities stand apart from any sentence, so every language reads right. */
export function OpenCities() {
  return (
    <p className="soon-open">
      <span>Open now</span>
      <b>{cityWords(usePlatform().served)}</b>
    </p>
  );
}

/**
 * Where VyapaarMate isn't open yet (features/cities.ts): their street with the shutters down and one going
 * up, their town on the signboard, and what they can do. An owner sees their own shop on it.
 */
export function SoonStreet({ who, place, shop, level: Title = "h2", children, note }: { who: "shop" | "customer"; place: string; shop?: { name: string; kind: ShopKind }; level?: "h1" | "h2"; children: ReactNode; note?: ReactNode }) {
  const row = shop ? [{ ...shop, own: true }, ...SOON_SHOPS.filter((one) => one.kind !== shop.kind)] : SOON_SHOPS;
  const ajar = shop ? 0 : 1;
  return (
    <section className="soon">
      <div className="fest">
        <img className="fest-street" src={streetPicture(SOON_STREET)} alt="" />
        <div className="fest-words">
          {place && (
            <span className="board" translate="no">
              <span className="en">{place}</span>
            </span>
          )}
          <Title className="d">{SOON_TITLE}</Title>
        </div>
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
      </div>
      <div className="soon-more">
        <p>{SOON_LINE[who]}</p>
        <OpenCities />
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
