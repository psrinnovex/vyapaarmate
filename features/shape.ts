import { distanceKm, type LatLng } from "./geo";

/**
 * An open area's edge on the map (features/areas.ts): its corners in order as [lat, lng], the last one
 * joined to the first. Areas are a few kilometres across, so the ground is taken as flat around each place.
 */
export type Shape = [number, number][];

/** Enough to follow a neighbourhood's streets, few enough to send to every phone and to drag by hand. */
export const CORNERS = { least: 3, most: 40 };

const DEGREE_KM = (6371 * Math.PI) / 180;
type Flat = [x: number, y: number];

/** The corners in kilometres east and north of a place. */
const flat = (shape: Shape, from: LatLng): Flat[] => {
  const east = DEGREE_KM * Math.cos((from.lat * Math.PI) / 180);
  return shape.map(([lat, lng]) => [(lng - from.lng) * east, (lat - from.lat) * DEGREE_KM]);
};
const next = <T>(list: T[], i: number) => list[(i + 1) % list.length];

/** How far a place is from an edge between two corners, the place being 0, 0. */
function fromEdge([ax, ay]: Flat, [bx, by]: Flat) {
  const [dx, dy] = [bx - ax, by - ay];
  const long = dx * dx + dy * dy;
  const t = long ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / long)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** How far a place is outside the shape, in kilometres; 0 anywhere inside it. */
export function kmOutside(shape: Shape, place: LatLng) {
  const corners = flat(shape, place);
  let inside = false;
  let km = Infinity;
  corners.forEach((a, i) => {
    const b = next(corners, i);
    if (a[1] > 0 !== b[1] > 0 && a[0] - (a[1] * (b[0] - a[0])) / (b[1] - a[1]) > 0) inside = !inside;
    km = Math.min(km, fromEdge(a, b));
  });
  return inside ? 0 : km;
}

/** The middle of the shape and how far its farthest corner is from there. */
export function circleOver(shape: Shape): LatLng & { km: number } {
  const half = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const middle = { lat: half(shape.map(([lat]) => lat)), lng: half(shape.map(([, lng]) => lng)) };
  return { ...middle, km: Math.max(...shape.map(([lat, lng]) => distanceKm(middle, { lat, lng }))) };
}

/** A circle by its corners, for an area that has no edge of its own. */
export const roundShape = ({ lat, lng, km }: LatLng & { km: number }, corners = 24): Shape =>
  Array.from({ length: corners }, (_, i) => {
    const turn = (i / corners) * 2 * Math.PI;
    return [lat + (km / DEGREE_KM) * Math.cos(turn), lng + ((km / DEGREE_KM) * Math.sin(turn)) / Math.cos((lat * Math.PI) / 180)];
  });

/** How much ground it covers, in square kilometres. */
export function sqKm(shape: Shape) {
  const corners = flat(shape, { lat: shape[0][0], lng: shape[0][1] });
  return Math.abs(corners.reduce((sum, a, i) => sum + a[0] * next(corners, i)[1] - next(corners, i)[0] * a[1], 0)) / 2;
}

const side = (a: number[], b: number[], c: number[]) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

/** Whether two of its edges cross, so it has no clear inside. */
export function crosses(shape: Shape) {
  return shape.some((a, i) =>
    shape.some((c, j) => {
      if (j <= i + 1 || (i === 0 && j === shape.length - 1)) return false;
      const [b, d] = [next(shape, i), next(shape, j)];
      return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
    })
  );
}

/** The shape with one more corner, between the two where it bends the edge least. */
export function withCorner(shape: Shape, { lat, lng }: LatLng): Shape {
  if (shape.length < 3) return [...shape, [lat, lng]];
  const corners = flat(shape, { lat, lng });
  const bend = corners.map((a, i) => Math.hypot(...a) + Math.hypot(...next(corners, i)) - Math.hypot(a[0] - next(corners, i)[0], a[1] - next(corners, i)[1]));
  const ways = bend.map((_, i) => i).sort((i, j) => bend[i] - bend[j]).map((i): Shape => [...shape.slice(0, i + 1), [lat, lng], ...shape.slice(i + 1)]);
  return ways.find((way) => !crosses(way)) ?? ways[0];
}

/** Drops the corners that matter least (Douglas and Peucker), so at most `most` are left. */
export function simpler(shape: Shape, most = CORNERS.most): Shape {
  const same = (a: number[], b: number[]) => a[0] === b[0] && a[1] === b[1];
  const once = shape.filter((corner, i) => !same(corner, next(shape, i)) || shape.length === 1);
  if (once.length < 4) return once;
  const from = { lat: once[0][0], lng: once[0][1] };
  const ground = flat(once, from);
  const far = ground.reduce((best, p, i) => (Math.hypot(...p) > Math.hypot(...ground[best]) ? i : best), 0);
  const line = [...once.keys(), 0];
  const thin = (part: number[], km: number): number[] => {
    if (part.length < 3) return part;
    const [a, b] = [ground[part[0]], ground[part.at(-1)!]];
    const off = part.slice(1, -1).map((i) => fromEdge([a[0] - ground[i][0], a[1] - ground[i][1]], [b[0] - ground[i][0], b[1] - ground[i][1]]));
    const worst = off.indexOf(Math.max(...off));
    if (off[worst] <= km) return [part[0], part.at(-1)!];
    return [...thin(part.slice(0, worst + 2), km).slice(0, -1), ...thin(part.slice(worst + 1), km)];
  };
  for (let km = 0.015; ; km *= 1.4) {
    const kept = [...thin(line.slice(0, far + 1), km).slice(0, -1), ...thin(line.slice(far), km).slice(0, -1)];
    if (kept.length <= most) return kept.map((i) => once[i]);
  }
}
