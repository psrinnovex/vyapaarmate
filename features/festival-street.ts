import scenes from "./festival-scenes.json";
import type { ReadyArt } from "./festivals";
import { closedOn, type Shop, type ShopKind } from "./sync/model";

/**
 * The festival street: the picture behind a festival on the website and in both apps
 * (ui/festival-scene.tsx, apps/mobile/src/screens/festival-scene.tsx). The shops on it are the real ones
 * near the customer, open or with the shutter down on the festival's own day. Each theme's light,
 * decoration and moving pieces are in festival-scenes.json, and scripts/generate-festival-scenes.mjs
 * draws the pictures.
 */
export interface Scene {
  light: "day" | "dusk" | "night";
  /** The colours of the sky, from the top down. */
  sky: string[];
  /** What hangs across the street. */
  hang: "marigold" | "paper" | "lanterns" | "bulbs";
  move: "fall" | "rise" | "fly" | "twinkle" | "burst" | "puff";
  pieces: string[];
  /** What stands in front of the shops, like lamps. */
  row?: string;
}
export const sceneOf = (art: ReadyArt) => scenes[art] as Scene;

export const streetPicture = (art: ReadyArt) => `/festival/street/${art}.webp`;
export const shopPicture = (kind: ShopKind, light: Scene["light"]) => `/festival/shop/${kind}-${light === "day" ? "day" : "night"}.webp`;
export const shutterPicture = (light: Scene["light"]) => `/festival/shop/shutter-${light === "day" ? "day" : "night"}.webp`;
export const piecePicture = (name: string) => `/festival/piece/${name}.webp`;
/** Bulbs are two pictures that take turns. */
export const hangPictures = (hang: Scene["hang"]) => (hang === "bulbs" ? ["/festival/hang/bulbs-0.webp", "/festival/hang/bulbs-1.webp"] : [`/festival/hang/${hang}.webp`]);

/** Sizes of the pictures, in shares of their own width and height. */
export const STREET_SHAPE = 1920 / 530;
export const SHOP_SHAPE = 319 / 399;
export const SIGN = { left: 0.105, top: 0.246, width: 0.79, height: 0.148 };
export const SHUTTER = { left: 0.142, top: 0.615, width: 0.716, height: 0.335 };

/** On the owner's lower strip the words reach the houses, so the sky's colour lies over the street behind them: how much, up to where, then none by the right edge. */
export const STRIP_SHADE = { much: 0.8, until: 0.64 };

export interface StreetShop {
  id: string;
  name: string;
  kind: ShopKind;
  closed: boolean;
}

/** The shops on the street: the festival's kind first, then the nearest; open or shut on its day. */
export function shopsOnStreet(near: Shop[], day: number, kind: ShopKind | null, most = 8): StreetShop[] {
  return [...near.filter((s) => s.kind === kind), ...near.filter((s) => s.kind !== kind)].slice(0, most).map((s) => ({ id: s.id, name: s.name, kind: s.kind, closed: closedOn(s, day) }));
}

export interface Piece {
  picture: string;
  /** Where it is, in shares of the scene; falling and rising pieces cross the whole height. */
  x: number;
  y: number;
  size: number;
  /** Seconds one round takes, and how far into it the piece starts. */
  lasts: number;
  into: number;
  sway: number;
  turn: number;
}

const COUNT: Record<Scene["move"], number> = { fall: 14, rise: 9, fly: 3, twinkle: 10, burst: 4, puff: 6 };
const SIZE: Record<Scene["move"], [number, number]> = { fall: [10, 18], rise: [18, 34], fly: [38, 58], twinkle: [10, 20], burst: [84, 132], puff: [104, 168] };
const LASTS: Record<Scene["move"], [number, number]> = { fall: [7, 12], rise: [8, 13], fly: [4, 6], twinkle: [2, 3.4], burst: [3.2, 4.4], puff: [5, 7] };
const TINY: Record<string, [number, number]> = { snow: [4, 10], ember: [3, 7] };

/** The pieces that move, spread evenly and the same every time, so the page and the server agree. `share` is for a smaller scene. */
export function piecesOf(scene: Scene, share = 1): Piece[] {
  const { move, pieces } = scene;
  // Big ones stay in the sky on the right, clear of the words.
  const aside = move === "fly" || move === "burst" || move === "puff";
  return Array.from({ length: Math.ceil(COUNT[move] * share) }, (_, i) => {
    const spread = (step: number) => ((i + 1) * step) % 1;
    const [a, b, c] = [spread(0.618), spread(0.414), spread(0.732)];
    const name = pieces[i % pieces.length];
    const between = ([low, high]: [number, number], t: number) => Math.round((low + (high - low) * t) * 10) / 10;
    const lasts = between(LASTS[move], b);
    return {
      picture: piecePicture(name),
      x: Math.round((move === "fly" ? 0.66 + a * 0.26 : aside ? 0.58 + a * 0.34 : 0.02 + a * 0.94) * 1000) / 1000,
      y: Math.round((aside ? 0.1 + c * 0.24 : 0.12 + c * 0.6) * 1000) / 1000,
      size: Math.round(between(TINY[name] ?? SIZE[move], c)),
      lasts,
      into: Math.round(lasts * a * 10) / 10,
      sway: Math.round((b - 0.5) * 48),
      turn: Math.round((c - 0.5) * 540),
    };
  });
}
