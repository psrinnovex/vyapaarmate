// The pictures of the festival street (features/festival-street.ts), drawn in 3D by scripts/scenes/street.js
// in a browser page and saved as WebP in public/festival: a street for each theme, a shop of each kind, the
// shutter, what hangs across the street and the pieces that move. Takes about ten minutes for everything.
//
//   npm i --no-save three && npm run brand:scenes            # everything
//   npm run brand:scenes -- streets ugadi holi               # these streets only
//   npm run brand:scenes -- shops | festoons | pieces | people
import { mkdir, readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";

// Playwright is on the machine rather than in this project.
const { chromium } = createRequire(import.meta.url)("playwright");

const OUT = "public/festival";
const THREE = process.env.THREE_DIR ?? "node_modules/three";
const scenes = JSON.parse(await readFile("features/festival-scenes.json", "utf8"));
const [part, ...only] = process.argv.slice(2);
const wants = (name) => !part || part === name;

// ---------- the page that draws ----------
const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module" src="/street.js"></script>`;
const FOLDERS = { three: THREE, clay: "public/clay", festival: "assets/festival" };
const server = http.createServer(async (request, response) => {
  const [, folder, ...rest] = request.url.split("/");
  const file = FOLDERS[folder] ? path.join(FOLDERS[folder], ...rest) : folder === "street.js" ? "scripts/scenes/street.js" : null;
  response.setHeader("content-type", { ".js": "text/javascript", ".png": "image/png" }[path.extname(file ?? "")] ?? "text/html");
  response.end(file ? await readFile(file).catch(() => "") : PAGE);
});
await new Promise((ready) => server.listen(0, ready));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

const jobs = [];
const save = (name, options, edit = (image) => image) => async (url) => {
  await writeFile(`${OUT}/${name}.webp`, await edit(sharp(Buffer.from(url.split(",")[1], "base64"))).webp({ quality: 82, alphaQuality: 90, effort: 6, ...options }).toBuffer());
};
const draw = (what, args, keep) => jobs.push({ what, args, keep });

if (wants("streets"))
  for (const [i, [key, scene]] of Object.entries(scenes).entries())
    if (!only.length || only.includes(key)) draw("street", [{ ...scene, seed: i + 2 }, 1920, 530], save(`street/${key}`));

// The shutter is the same on every shop: the part of a closed one under its awning (SHUTTER in features/festival-street.ts).
const [SIZE, VIEW] = [84, { w: 3.8, h: 4.75 }];
const [W, H] = [Math.round(SIZE * VIEW.w), Math.round(SIZE * VIEW.h)];
const SHUTTER = { left: Math.round(0.142 * W), top: Math.round(0.615 * H), width: Math.round(0.716 * W), height: Math.round(0.335 * H) };
if (wants("shops"))
  for (const light of ["day", "night"]) {
    for (const kind of ["tiffin", "kitchen", "bakery", "kirana", "salon", "clinic"]) draw("shop", [kind, false, light, SIZE], save(`shop/${kind}-${light}`));
    draw("shop", ["kirana", true, light, SIZE], save(`shop/shutter-${light}`, {}, (image) => image.extract(SHUTTER)));
  }
if (wants("festoons")) {
  for (const name of ["marigold", "paper", "lanterns"]) draw("festoon", [name, 150], save(`hang/${name}`));
  // Two pictures of the same bulbs, every other one lit, that take turns.
  for (const on of [0, 1]) draw("festoon", ["bulbs", 150, on], save(`hang/bulbs-${on}`));
}
// The people of ui/street-person.tsx, in layers that move on their own.
if (wants("people")) for (const who of ["keeper", "seeker"]) for (const layer of ["body", "head", "blink", "arm"]) draw("person", [who, layer, 110], save(`people/${who}-${layer}`));

const page = async () => {
  const p = await browser.newPage();
  p.on("pageerror", (error) => console.error(String(error)));
  await p.goto(`http://localhost:${server.address().port}/`);
  await p.waitForFunction("window.ready", null, { timeout: 60_000 });
  return p;
};
for (const folder of ["street", "shop", "hang", "piece", "people"]) await mkdir(`${OUT}/${folder}`, { recursive: true });
if (wants("pieces")) {
  const first = await page();
  const made = await first.evaluate(() => window.pieces);
  await first.close();
  for (const name of made) draw("piece", [name, name.startsWith("firework") || name.startsWith("puff") ? 256 : 96], save(`piece/${name}`));
  // The festival icons' own objects, small; a kite or a balloon comes in more colours.
  const turned = { "kite-green": ["kite", 120], "kite-blue": ["kite", 210], "balloon-blue": ["balloon", 215], "balloon-green": ["balloon", 130] };
  const used = new Set(Object.values(scenes).flatMap((s) => [...s.pieces, ...(s.row ? [s.row] : [])]).filter((name) => !made.includes(name)));
  for (const name of used) {
    const [object, hue] = turned[name] ?? [name, 0];
    await sharp(await sharp(`assets/festival/${object}.png`).trim({ threshold: 1 }).toBuffer()).resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).modulate({ hue }).webp({ quality: 85, effort: 6 }).toFile(`${OUT}/piece/${name}.webp`);
  }
}

// A new page every few pictures: a long-lived one runs out of memory.
const total = jobs.length;
const started = Date.now();
await Promise.all(
  Array.from({ length: Number(process.env.PAGES ?? 2) }, async () => {
    while (jobs.length) {
      const p = await page();
      for (let i = 0; i < 6 && jobs.length; i++) {
        const { what, args, keep } = jobs.shift();
        await keep(await p.evaluate(([w, a]) => window.draw[w](...a), [what, args]));
      }
      await p.close();
    }
  })
);
await browser.close();
server.close();
console.log(`Drew ${total} pictures in ${Math.round((Date.now() - started) / 1000)} s.`);
