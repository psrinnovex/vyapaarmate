import { circleOver, kmOutside, type Shape } from "@/features/shape";

/** Squares across the map of distances: an edge comes out within a few metres of where it is. */
const ACROSS = 72;
const DEGREE_KM = 111.195;

/**
 * The line `km` outside a shape all the way round, for the map: the outer edge first, then any holes the
 * shape closes around. Read from a grid of distances (marching squares), so a deep bend can't fold it over.
 */
export function around(shape: Shape, km: number): Shape[] {
  const over = circleOver(shape);
  const east = DEGREE_KM * Math.cos((over.lat * Math.PI) / 180);
  const reach = over.km + km * 1.2;
  const step = (2 * reach) / ACROSS;
  const place = (x: number, y: number): [number, number] => [over.lat + (y * step - reach) / DEGREE_KM, over.lng + (x * step - reach) / east];
  const off = Array.from({ length: ACROSS + 1 }, (_, y) => Array.from({ length: ACROSS + 1 }, (_, x) => {
    const [lat, lng] = place(x, y);
    return kmOutside(shape, { lat, lng }) - km;
  }));
  // Where the line cuts each side of a square, and the cuts it joins.
  const cuts = new Map<string, { at: [number, number]; to: string[] }>();
  const cut = (x: number, y: number, up: boolean) => {
    const [a, b] = [off[y][x], up ? off[y + 1][x] : off[y][x + 1]];
    if (a <= 0 === b <= 0) return null;
    const key = `${x} ${y} ${up}`;
    const t = a / (a - b);
    if (!cuts.has(key)) cuts.set(key, { at: up ? place(x, y + t) : place(x + t, y), to: [] });
    return key;
  };
  const join = (a: string, b: string) => (cuts.get(a)!.to.push(b), cuts.get(b)!.to.push(a));
  for (let y = 0; y < ACROSS; y++) {
    for (let x = 0; x < ACROSS; x++) {
      const sides = [cut(x, y, false), cut(x + 1, y, true), cut(x, y + 1, false), cut(x, y, true)].filter((key) => key !== null);
      for (let i = 0; i + 1 < sides.length; i += 2) join(sides[i], sides[i + 1]);
    }
  }
  const lines: Shape[] = [];
  const done = new Set<string>();
  for (const start of cuts.keys()) {
    const line: Shape = [];
    for (let key: string | undefined = start; key && !done.has(key); key = cuts.get(key)!.to.find((other) => !done.has(other))) {
      done.add(key);
      line.push(cuts.get(key)!.at);
    }
    if (line.length > 2) lines.push(line);
  }
  return lines.sort((a, b) => circleOver(b).km - circleOver(a).km);
}
