"use client";

import "./festival-scene.css";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { hangPictures, piecePicture, piecesOf, sceneOf, shopPicture, shutterPicture, SHUTTER, SIGN, streetPicture, STRIP_SHADE, type StreetShop } from "@/features/festival-street";
import { artPath, type ReadyArt } from "@/features/festivals";
import Link from "@/ui/link";

const share = (box: { left: number; top: number; width: number; height: number }): CSSProperties => ({ left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` });

/**
 * A festival over the street of shops near someone (features/festival-street.ts): the real names on the
 * signs, and a shutter down on each shop that is closed that day. The shutters roll up when the street
 * comes into view, and everything rests while it is off the screen. With less motion asked for, it is a
 * still picture.
 */
export function FestivalScene({ art, title, text, shops, strip = false, children }: { art: ReadyArt; title: string; text: string; shops: (StreetShop & { href?: string })[]; strip?: boolean; children?: ReactNode }) {
  const scene = sceneOf(art);
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const watch = new IntersectionObserver(([entry]) => {
      setOn(entry.isIntersecting);
      if (entry.intersectionRatio > 0.4) setSeen(true);
    }, { threshold: [0, 0.4, 0.5] });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={box} className="fest" data-light={scene.light} data-move={scene.move} data-strip={strip || undefined} data-on={on} style={{ background: scene.sky[0] }}>
      <img className="fest-street" src={streetPicture(art)} alt="" />
      {strip && <i className="fest-shade" style={{ opacity: STRIP_SHADE.much, backgroundImage: `linear-gradient(90deg, ${scene.sky[0]} ${STRIP_SHADE.until * 100}%, transparent)` }} />}
      <div className="fest-air" aria-hidden="true">
        {piecesOf(scene, strip ? 0.5 : 1).map((p, i) => (
          <span key={i} className={p.picture.includes("/kite") ? "fest-kite" : undefined} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: p.size, height: p.size, "--lasts": `${p.lasts}s`, "--into": `-${p.into}s`, "--sway": `${p.sway}px`, "--turn": `${p.turn}deg` } as CSSProperties}>
            <img src={p.picture} alt="" />
          </span>
        ))}
      </div>
      <div className="fest-hang" aria-hidden="true">
        {hangPictures(scene.hang).map((picture) => (
          <i key={picture} style={{ backgroundImage: `url(${picture})` }} />
        ))}
      </div>
      <img className="fest-art" src={artPath(art)} alt="" />
      <div className="fest-words">
        <h2 className="d">{title}</h2>
        <p>{text}</p>
        {children}
      </div>
      {shops.length > 0 && (
        <ul className="fest-shops">
          {shops.map((shop, i) => {
            const shut = shop.closed || !seen;
            const front = (
              <>
                <img src={shopPicture(shop.kind, scene.light)} alt="" />
                <span className="fest-gate" style={share(SHUTTER)}>
                  <span data-shut={shut} style={{ transitionDelay: seen && !shop.closed ? `${200 + i * 90}ms` : undefined }}>
                    <img src={shutterPicture(scene.light)} alt="" />
                    {shop.closed && <b>Closed</b>}
                  </span>
                </span>
                <span className="fest-sign" style={share(SIGN)}>
                  <span>{shop.name}</span>
                </span>
              </>
            );
            return (
              <li key={shop.id}>
                {shop.href ? (
                  <Link className="fest-shop" href={shop.href} aria-label={shop.closed ? `${shop.name}, closed` : shop.name} transitionTypes={["nav-forward"]}>
                    {front}
                  </Link>
                ) : (
                  <div className="fest-shop">{front}</div>
                )}
                {scene.row && <img className="fest-row" src={piecePicture(scene.row)} alt="" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
