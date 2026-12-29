// Draws the festival street in 3D clay, to match the festival icons. Runs in a browser page
// (scripts/generate-festival-scenes.mjs opens it) and hands back pictures.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PITCH = 0.2;

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- materials and shapes ----------
const clay = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, envMapIntensity: 0.3, ...more });
const lit = (color, strength = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
function mesh(geometry, material, at = V(0, 0, 0), turn = null) {
  const m = new THREE.Mesh(geometry, material?.isMaterial ? material : clay(material));
  m.position.copy(at);
  if (turn) m.rotation.set(turn.x, turn.y, turn.z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const ball = (r) => new THREE.SphereGeometry(r, 32, 20);
const tube = (r, h, r2 = r) => new THREE.CylinderGeometry(r2, r, h, 32);
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
/** The same numbers every time, so a picture drawn again is the same picture. */
function dice(seed) {
  let a = seed >>> 0;
  return (from = 0, to = 1) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (to - from);
  };
}

/** One mesh out of a street's thousands of parts, each keeping its colour: drawn at once, it is many times faster. */
function together(group) {
  group.updateMatrixWorld(true);
  const parts = { clay: [], lit: [] };
  group.traverse((o) => {
    if (!o.isMesh || o.material.map) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    g.deleteAttribute("uv");
    const { r, g: green, b } = o.material.color;
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [r, green, b][i % 3]), 3));
    parts[o.material.isMeshBasicMaterial ? "lit" : "clay"].push(g);
  });
  const whole = new THREE.Group();
  for (const [kind, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const m = mesh(mergeGeometries(list), kind === "lit" ? new THREE.MeshBasicMaterial({ vertexColors: true }) : clay("#ffffff", { vertexColors: true }));
    m.castShadow = kind === "clay";
    whole.add(m);
  }
  group.traverse((o) => o.isMesh && o.material.map && whole.add(o.clone()));
  return whole;
}

const pictures = new Map();
/** A festival object as a card that stands in the scene and throws a shadow. */
async function card(url, size, at, more = {}) {
  if (!pictures.has(url)) {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    pictures.set(url, t);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: pictures.get(url), transparent: true, alphaTest: 0.35, ...more }));
  m.position.copy(at);
  m.castShadow = true;
  return m;
}

// ---------- a shop ----------
/** Sizes every shop shares, so the name and the shutter land in the same place on each (features/festival-street.ts). */
const SHOP = { w: 3.2, h: 3.55, d: 1.3, gapW: 2.72, gapH: 1.92 };
const KINDS = {
  tiffin: { wall: "#F7C35B", trim: "#C4452F", awning: ["#D8432E", "#FFF6EA"], shelf: ["steaming_bowl", "hot_beverage"] },
  kitchen: { wall: "#F29A76", trim: "#8A3B2A", awning: ["#1F8A57", "#FFF6EA"], shelf: ["pot_of_food", "takeout_box"] },
  bakery: { wall: "#F6B7C4", trim: "#A8486A", awning: ["#E0557F", "#FFF6EA"], shelf: ["shortcake", "bread"] },
  kirana: { wall: "#8CCB9B", trim: "#1F6B46", awning: ["#2A8F5B", "#FFF6EA"], shelf: ["basket", "leafy_green"] },
  salon: { wall: "#A9B8F2", trim: "#3E4A9C", awning: ["#4355C8", "#FFF6EA"], shelf: ["barber_pole", "scissors"] },
  clinic: { wall: "#9ED9E0", trim: "#1E7480", awning: ["#1B8FA0", "#FFF6EA"], shelf: ["stethoscope", "pill"] },
};

async function shop(kind, { shut = false, night = false }) {
  const look = KINDS[kind];
  const g = new THREE.Group();
  const { w, h, d, gapW, gapH } = SHOP;
  const side = (w - gapW) / 2;
  g.add(mesh(box(side, h, d, 0.05), look.wall, V(-w / 2 + side / 2, h / 2, 0)), mesh(box(side, h, d, 0.05), look.wall, V(w / 2 - side / 2, h / 2, 0)));
  g.add(mesh(box(w, h - gapH, d, 0.05), look.wall, V(0, gapH + (h - gapH) / 2, 0)));
  g.add(mesh(box(w + 0.22, 0.2, d + 0.16, 0.08), look.trim, V(0, h + 0.06, 0)));
  // Inside: a warm wall, shelves of jars and the counter with what this shop is about.
  const room = night ? lit("#FFC56B", 1.05) : clay("#FFE3AE", { emissive: "#FFB95A", emissiveIntensity: 0.28 });
  const back = mesh(new THREE.PlaneGeometry(gapW, gapH), room, V(0, gapH / 2, -0.42));
  back.castShadow = false;
  g.add(back, mesh(new THREE.BoxGeometry(gapW, 0.05, d), look.trim, V(0, 0.025, 0)));
  const roll = dice(kind.length * 97 + kind.charCodeAt(0));
  const jars = ["#E4572E", "#F3A712", "#2E86AB", "#76B041", "#F6D8AE", "#C1498B"];
  for (const y of [1.02, 1.5]) {
    g.add(mesh(box(gapW - 0.1, 0.06, 0.3, 0.02), "#A8693A", V(0, y, -0.28)));
    for (let x = -gapW / 2 + 0.2; x < gapW / 2 - 0.1; x += 0.23) {
      const tall = roll(0.2, 0.32);
      g.add(mesh(tube(0.085, tall), clay(jars[Math.floor(roll(0, jars.length))], { roughness: 0.4 }), V(x + roll(-0.02, 0.02), y + 0.03 + tall / 2, -0.26)));
    }
  }
  g.add(mesh(box(gapW - 0.06, 0.62, 0.42, 0.05), look.trim, V(0, 0.33, 0.34)), mesh(box(gapW, 0.09, 0.54, 0.04), "#FFF3DF", V(0, 0.67, 0.34)));
  const [first, second] = look.shelf;
  g.add(await card(`/clay/${first}.png`, 0.82, V(-0.58, 1.08, 0.5)), await card(`/clay/${second}.png`, 0.74, V(0.56, 1.05, 0.5)));
  // The shutter: every slat a roll of the same steel.
  if (shut) {
    const slats = 13;
    for (let i = 0; i < slats; i++) g.add(mesh(box(gapW, gapH / slats + 0.015, 0.12, 0.055), i === 0 ? "#6E7C78" : "#9FB0AA", V(0, (i + 0.5) * (gapH / slats), 0.62)));
    g.add(mesh(box(0.5, 0.07, 0.1, 0.03), "#56625E", V(0, 0.3, 0.72)));
  }
  // The awning, in slabs of cloth with a straight hem, so the shutter comes down from right under it.
  const strips = 10;
  const sw = (w + 0.1) / strips;
  for (let i = 0; i < strips; i++) {
    const cloth = clay(look.awning[i % 2], { roughness: 0.75 });
    const x = -(w + 0.1) / 2 + sw * (i + 0.5);
    g.add(mesh(box(sw + 0.006, 0.07, 0.98, 0.03), cloth, V(x, gapH + 0.31, d / 2 + 0.4), V(0.5, 0, 0)));
    g.add(mesh(box(sw + 0.006, 0.24, 0.07, 0.03), cloth, V(x, gapH - 0.02, d / 2 + 0.83)));
  }
  // The signboard is empty: the shop's own name goes on it.
  g.add(mesh(box(w - 0.12, 0.78, 0.16, 0.07), clay("#050505", { roughness: 0.9, envMapIntensity: 0.05 }), V(0, h - 0.47, d / 2 + 0.06)));
  if (night) {
    const glow = new THREE.PointLight("#FFB24D", 2.2, 5, 1.6);
    glow.position.set(0, 1.4, 1.1);
    g.add(glow);
  }
  return g;
}

// ---------- the street behind ----------
function palm(size, green, bark, roll) {
  const g = new THREE.Group();
  const lean = roll(-0.18, 0.18);
  for (let i = 0; i < 9; i++) g.add(mesh(tube(0.11 - i * 0.004, 0.34), bark, V(Math.sin(lean * i * 0.32) * 0.5, 0.17 + i * 0.3, 0)));
  const top = V(Math.sin(lean * 9 * 0.32) * 0.5, 2.8, 0);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const leaf = new THREE.Group();
    for (let j = 0; j < 6; j++) leaf.add(mesh(box(0.4, 0.07, 0.34 - j * 0.045, 0.035), green, V(0.18 + j * 0.24, -j * j * 0.035, 0), V(0, 0, -j * 0.14)));
    leaf.position.copy(top);
    leaf.rotation.y = a;
    g.add(leaf);
  }
  for (let i = 0; i < 3; i++) g.add(mesh(ball(0.12), bark, V(top.x + Math.cos(i * 2.1) * 0.16, top.y - 0.12, Math.sin(i * 2.1) * 0.16 + 0.1)));
  g.scale.setScalar(size);
  return g;
}

function house(w, h, wall, trim, night, roll) {
  const g = new THREE.Group();
  g.add(mesh(box(w, h, 1, 0.06), wall, V(0, h / 2, 0)), mesh(box(w + 0.14, 0.14, 1.1, 0.05), trim, V(0, h, 0)));
  const columns = Math.max(1, Math.round(w / 0.8));
  for (let y = 0.75; y < h - 0.45; y += 0.86)
    for (let i = 0; i < columns; i++) {
      const x = (i - (columns - 1) / 2) * (w / columns);
      const on = night && roll() > 0.35;
      g.add(mesh(box(0.36, 0.48, 0.08, 0.04), on ? lit("#FFC873", 1.05) : clay(mix(wall, "#2B3A55", 0.45)), V(x, y, 0.5)), mesh(box(0.46, 0.07, 0.2, 0.03), trim, V(x, y - 0.29, 0.54)));
    }
  // The black water tank every roof has.
  if (roll() > 0.3) {
    const x = roll(-w / 4, w / 4);
    g.add(mesh(tube(0.24, 0.42), mix("#20242B", wall, 0.25), V(x, h + 0.42, 0)), mesh(tube(0.24, 0.09, 0.1), mix("#20242B", wall, 0.25), V(x, h + 0.67, 0)), mesh(box(0.5, 0.12, 0.5, 0.02), trim, V(x, h + 0.14, 0)));
  }
  return g;
}

function cloud(color, roll) {
  const g = new THREE.Group();
  for (const [x, y, r] of [[0, 0, 0.5], [0.52, -0.06, 0.38], [-0.54, -0.08, 0.36], [0.24, 0.22, 0.36], [-0.24, 0.16, 0.34], [0.9, -0.16, 0.24], [-0.88, -0.17, 0.22]]) g.add(mesh(ball(r * roll(0.92, 1.08)), clay(color, { roughness: 0.9, emissive: color, emissiveIntensity: 0.25 }), V(x, y, 0)));
  g.scale.set(1, 0.8, 0.6);
  return g;
}

const HOUSES = {
  candy: ["#FF9E7A", "#7CCBBE", "#F7CB5E", "#BBA4EE"],
  warm: ["#FFB057", "#F08A5D", "#F9D976", "#D9775F"],
  rose: ["#FF9DB0", "#C79AE8", "#FFC48A", "#F27C93"],
  cool: ["#8FB4F5", "#8AD0DC", "#B7A6F0", "#F2C6A0"],
  green: ["#8CCB8A", "#F5D67B", "#6FC2A8", "#F2B48A"],
};

/** The sky, the houses across the street, palms and the pavement the shops stand on. */
async function street({ sky, light, houses: set, seed, moon, view }) {
  const houses = HOUSES[set];
  // Things in the sky are far behind, and the camera looks down a little: this puts them where they should show.
  const aloft = (x, y, z) => V(x * view.w, view.y + view.h / 2 + ((y - 0.5) * view.h + z * Math.sin(PITCH)) / Math.cos(PITCH), z);
  const g = new THREE.Group();
  const night = light === "night";
  const roll = dice(seed);
  const [top, low] = sky;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 512;
  const p = c.getContext("2d");
  const wash = p.createLinearGradient(0, 0, 0, 512);
  wash.addColorStop(0, top);
  // At dusk the glow stays low, so white words can be read above it.
  const dusk = light === "dusk";
  wash.addColorStop(dusk ? 0.32 : 0.12, top);
  wash.addColorStop(dusk ? 0.64 : 0.58, low);
  wash.addColorStop(1, low);
  p.fillStyle = wash;
  p.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  g.userData.sky = t;
  const { w } = view;
  const haze = (color, far) => mix(color, low, far);
  // Two rows of houses, the farther one closer to the sky's colour.
  for (const [z, far, tall, from] of [[-9, night ? 0.72 : 0.62, 0.9, -w / 2], [-5.5, night ? 0.42 : 0.3, 0.5, -w / 2 - 0.6]]) {
    let x = from;
    while (x < w / 2 + 1) {
      const hw = roll(1.5, 2.6);
      const color = houses[Math.floor(roll(0, houses.length))];
      const home = house(hw, tall + roll(0.7, 1.9), haze(night ? mix(color, top, 0.45) : color, far), haze(night ? mix("#FFFFFF", top, 0.6) : light === "dusk" ? mix("#FFFFFF", low, 0.6) : "#FFFFFF", far * 0.8), night, roll);
      home.position.set(x + hw / 2, 0, z);
      g.add(home);
      x += hw + roll(0.05, 0.5);
      if (roll() > 0.55) {
        const tree = palm(roll(0.95, 1.35), haze(night ? "#1C5A41" : "#3E9B57", far * 0.7), haze(night ? "#3A2A22" : "#9B6B45", far * 0.7), roll);
        tree.position.set(x + 0.2, 0, z + 0.9);
        g.add(tree);
        x += 0.5;
      }
    }
  }
  // Pavement, the painted kerb and the road.
  const paving = night ? mix("#C9BFD6", top, 0.45) : mix("#F3E9DC", low, 0.25);
  g.add(mesh(new THREE.BoxGeometry(w + 6, 0.3, 16), clay(paving), V(0, -0.15, -5.4)));
  for (let x = -w / 2 - 1, i = 0; x < w / 2 + 1; x += 1.0, i++) g.add(mesh(box(0.97, 0.34, 0.36, 0.06), i % 2 ? (night ? "#1A1A1F" : "#26262B") : night ? "#D9A300" : "#FFC61A", V(x, -0.16, 2.62)));
  g.add(mesh(new THREE.BoxGeometry(w + 6, 0.3, 6), clay(night ? mix("#3A3A48", top, 0.3) : "#6B6F7B"), V(0, -0.5, 5.5)));
  if (!night)
    for (const [x, y, s] of [[0.1, 0.66, 0.9], [0.24, 0.84, 0.7], [0.4, 0.7, 0.9], [-0.3, 0.64, 0.6]]) {
      // White words sit on the left of a dusk sky.
      if (light === "dusk" && x < 0) continue;
      const puff = cloud(mix("#FFFFFF", top, 0.1), roll);
      puff.position.copy(aloft(x, y, -13));
      puff.scale.multiplyScalar(s);
      g.add(puff);
    }
  else
    for (let i = 0; i < 80; i++) {
      const star = new THREE.Mesh(ball(roll(0.012, 0.035)), lit("#FFF6D8", roll(0.6, 1)));
      star.position.copy(aloft(roll(-0.5, 0.5), roll(0.5, 0.98), -14));
      g.add(star);
    }
  if (moon) g.add(Object.assign(await card(`/festival/${moon}.png`, 2.2, aloft(0.1, 0.78, -13)), { castShadow: false }));
  return g;
}

// ---------- festoons, hung across the street ----------
const HANG = 4;
const curve = (x, deep) => -deep * (1 - ((2 * x) / HANG - 1) ** 2);
const FESTOONS = {
  /** Marigolds on a string, with the mango leaves every doorway gets. */
  marigold(g, roll) {
    for (const deep of [0.62]) {
      for (let i = 0; i < 30; i++) {
        const x = (i / 30) * HANG;
        const flower = new THREE.Group();
        const color = i % 6 < 3 ? "#FF8A00" : "#FFC400";
        for (let j = 0; j < 11; j++) {
          const a = j * 2.4;
          flower.add(mesh(ball(0.05), color, V(Math.cos(a) * 0.055 * Math.sqrt(j / 3), Math.sin(a) * 0.055 * Math.sqrt(j / 3), 0.03 + (11 - j) * 0.003)));
        }
        flower.position.set(x, curve(x, deep), roll(-0.02, 0.02));
        flower.scale.setScalar(roll(0.95, 1.12));
        g.add(flower);
      }
      for (let i = 0; i < 10; i++) {
        const x = (i + 0.5) * (HANG / 10);
        const leaf = mesh(ball(0.1), clay("#3E8E41", { roughness: 0.5 }), V(x, curve(x, deep) - 0.27, -0.06), V(0, 0, roll(-0.12, 0.12)));
        leaf.scale.set(0.62, 2.1, 0.3);
        g.add(leaf);
      }
    }
  },
  /** Little bulbs, the ones on every shutter from Dasara to New Year. `on` draws them lit. */
  bulbs(g, roll, on) {
    const colors = ["#FFD04A", "#FF6B5E", "#5CC8FF", "#7BE07F", "#FF8AD0"];
    wire(g, 0.5, "#20222A", 0.014);
    for (let i = 0; i < 14; i++) {
      const x = (i + 0.5) * (HANG / 14);
      const y = curve(x, 0.5);
      const lamp = colors[i % colors.length];
      g.add(mesh(tube(0.035, 0.08), "#20222A", V(x, y - 0.05, 0)));
      const bulb = mesh(ball(0.075), on === undefined || i % 2 === on ? lit(lamp, 1.15) : clay(mix(lamp, "#3A3F55", 0.45), { roughness: 0.25 }), V(x, y - 0.16, 0));
      bulb.scale.y = 1.35;
      g.add(bulb);
    }
  },
  /** Cut paper flags. */
  paper(g, roll, _on, colors = ["#FF5C7A", "#FFC21A", "#22B8A6", "#7A6CF0", "#FF8A3C"]) {
    wire(g, 0.5, "#F6F1E6", 0.016);
    for (let i = 0; i < 10; i++) {
      const x = (i + 0.5) * (HANG / 10);
      const flag = new THREE.Shape([new THREE.Vector2(-0.15, 0), new THREE.Vector2(0.15, 0), new THREE.Vector2(0, -0.38)]);
      g.add(mesh(new THREE.ExtrudeGeometry(flag, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), clay(colors[i % colors.length], { roughness: 0.8 }), V(x, curve(x, 0.5) - 0.01, 0), V(roll(-0.25, 0.1), roll(-0.2, 0.2), (0.5 - x / HANG) * 0.35)));
    }
  },
  /** Paper lanterns of three sizes, lit from inside. */
  lanterns(g, roll) {
    wire(g, 0.42, "#2A2530", 0.014);
    [["#FF9E3D", 0.2], ["#F25C54", 0.27], ["#FFD166", 0.22], ["#F78FB3", 0.25]].forEach(([color, r], i) => {
      const x = (i + 0.5) * (HANG / 4);
      const y = curve(x, 0.42) - 0.12 - r;
      const body = mesh(ball(r), clay(color, { emissive: color, emissiveIntensity: 0.55, roughness: 0.8 }), V(x, y, 0));
      body.scale.y = 0.86;
      g.add(body, mesh(tube(r * 0.42, 0.06), "#4A2A20", V(x, y + r * 0.84, 0)), mesh(tube(r * 0.42, 0.06), "#4A2A20", V(x, y - r * 0.84, 0)));
      for (const t of [-0.5, 0, 0.5]) g.add(mesh(new THREE.TorusGeometry(r * Math.sqrt(1 - t * t) * 1.005, 0.007, 8, 40), clay(mix(color, "#7A2E12", 0.35)), V(x, y + t * r * 0.86, 0), V(Math.PI / 2, 0, 0)));
      g.add(mesh(tube(0.016, 0.16), color, V(x, y - r * 0.84 - 0.1, 0)));
    });
  },
};
function wire(g, deep, color, r) {
  const points = Array.from({ length: 41 }, (_, i) => V((i / 40) * HANG, curve((i / 40) * HANG, deep), -0.02));
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 80, r, 8), color));
}

// ---------- the pieces that move ----------
function petal(color) {
  const g = new THREE.PlaneGeometry(1, 1.5, 18, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, t] = [p.getX(i) * 2, p.getY(i) / 1.5 + 0.5];
    const wide = 0.5 * Math.sin(Math.PI * Math.min(1, t ** 0.75)) + 0.02;
    p.setXYZ(i, x * wide, (t - 0.5) * 1.5, -0.35 * x * x * wide + 0.3 * Math.sin(t * 2.6));
  }
  g.computeVertexNormals();
  return mesh(g, clay(color, { side: THREE.DoubleSide, roughness: 0.5 }), V(0, 0, 0), V(-0.25, 0.3, 0.5));
}
const PIECES = {
  "petal-orange": () => petal("#FF8A1F"),
  "petal-yellow": () => petal("#FFC928"),
  "petal-pink": () => petal("#FF86AE"),
  "petal-red": () => petal("#E23B3B"),
  "petal-white": () => petal("#FFF4E6"),
  leaf: () => petal("#4FA24B"),
  "confetti-pink": () => mesh(box(1, 0.55, 0.12, 0.05), "#FF5C8A", V(0, 0, 0), V(0.5, 0.5, 0.4)),
  "confetti-yellow": () => mesh(box(0.8, 0.8, 0.12, 0.05), "#FFC83D", V(0, 0, 0), V(0.4, -0.5, 0.2)),
  "confetti-blue": () => mesh(new THREE.TorusGeometry(0.42, 0.13, 16, 40), "#45A8FF", V(0, 0, 0), V(0.6, 0.4, 0)),
  snow: () => mesh(ball(0.6), clay("#FFFFFF", { emissive: "#DCEBFF", emissiveIntensity: 0.4 })),
  ember: () => mesh(ball(0.45), lit("#FFB347", 1.1)),
  /** Where a shop will be, as on the maps. */
  "map-pin"() {
    const g = new THREE.Group();
    g.add(turned([[0, -0.84], [0.1, -0.68], [0.28, -0.34], [0.44, 0], [0.48, 0.26], [0.4, 0.52], [0.22, 0.68], [0, 0.73]], "#15181A"));
    g.add(mesh(ball(0.27), "#FFFFFF", V(0, 0.24, 0.3)), mesh(ball(0.17), "#1EC926", V(0, 0.25, 0.46)));
    return g;
  },
  "sky-lantern"() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.52, 0.36, 0.95, 32), clay("#FFB65C", { emissive: "#FF8A2B", emissiveIntensity: 0.7 }), V(0, 0.05, 0)));
    const cap = mesh(ball(0.52), clay("#FFC77A", { emissive: "#FF9A3B", emissiveIntensity: 0.6 }), V(0, 0.52, 0));
    cap.scale.y = 0.45;
    g.add(cap, mesh(new THREE.TorusGeometry(0.36, 0.035, 12, 40), "#8A4A1C", V(0, -0.43, 0), V(Math.PI / 2, 0, 0)));
    return g;
  },
};
/** Gulal in the air, and fireworks: thousands of grains, thick in the middle or thrown outwards. */
function grains(size, colors, firework) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const p = c.getContext("2d");
  const roll = dice(colors.length * 31 + colors[0].charCodeAt(2));
  const dot = (x, y, r, color, alpha) => {
    p.globalAlpha = alpha;
    p.fillStyle = color;
    p.beginPath();
    p.arc(x, y, r, 0, 7);
    p.fill();
  };
  const [half, unit] = [size / 2, size / 256];
  if (firework) {
    for (let ray = 0; ray < 26; ray++) {
      const a = (ray / 26) * Math.PI * 2 + roll(-0.05, 0.05);
      const far = (ray % 2 ? 0.93 : 0.66) * half * roll(0.92, 1);
      for (let i = 0; i < 15; i++) {
        const t = 0.22 + (i / 14) * 0.78;
        dot(half + Math.cos(a) * far * t, half + Math.sin(a) * far * t + t * t * 9 * unit, (0.7 + t * 2.3) * unit, i > 11 ? "#FFFFFF" : colors[ray % colors.length], 0.25 + t * 0.75);
      }
    }
    return c.toDataURL("image/png");
  }
  const lobes = Array.from({ length: 9 }, () => [roll(-0.42, 0.42) * half, roll(-0.36, 0.36) * half, roll(0.22, 0.42) * half]);
  for (let i = 0; i < 9000; i++) {
    const [lx, ly, lr] = lobes[Math.floor(roll(0, lobes.length))];
    const a = roll(0, Math.PI * 2);
    const r = lr * Math.sqrt(-2 * Math.log(roll(0.001, 1))) * 0.52;
    const [x, y] = [half + lx + Math.cos(a) * r, half + ly + Math.sin(a) * r];
    const edge = Math.max(0, 1 - (Math.hypot(x - half, y - half) / half) ** 3);
    dot(x, y, roll(0.6, 4.2) * unit, colors[Math.floor(roll(0, colors.length))], roll(0.1, 0.42) * edge);
  }
  return c.toDataURL("image/png");
}
const GRAINS = {
  "puff-pink": [["#FF3D8B", "#FF6FAE", "#E0257A"]],
  "puff-yellow": [["#FFC21A", "#FFD75E", "#FFA51F"]],
  "puff-blue": [["#3A8DFF", "#6FB2FF", "#6A5BFF"]],
  "puff-green": [["#2FBF71", "#6BD99A", "#1E9E8A"]],
  "firework-gold": [["#FFD166", "#FFB02E"], true],
  "firework-pink": [["#FF7AB8", "#FF4D8D"], true],
  "firework-blue": [["#7CD0FF", "#5B8CFF"], true],
  "firework-green": [["#8CF0A4", "#3FD58A"], true],
};

// ---------- the people on the street ----------
/** A stick of clay with round ends, from one point to another. */
function limb(from, to, r, color) {
  const way = to.clone().sub(from);
  const m = mesh(new THREE.CapsuleGeometry(r, way.length(), 12, 28), color, from.clone().add(to).multiplyScalar(0.5));
  m.quaternion.setFromUnitVectors(V(0, 1, 0), way.normalize());
  return m;
}
const squashed = (m, x, y, z) => (m.scale.set(x, y, z), m);
const turned = (points, color, from = 0, long = Math.PI * 2) => mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 64, from, long), clay(color, { side: THREE.DoubleSide }));

const SHOULDER = V(0.5, 1.72, 0.05);
const NECK = V(0, 1.86, 0);
const EYE = { x: 0.225, y: 2.5, z: 0.6 };
const LOOKS = {
  /** The shopkeeper: a white shirt with the sleeves rolled up, a green apron and a moustache. */
  keeper: { skin: "#B9754A", hair: "#1F1A1C", top: "#FFF6E8", legs: "#33406B", shoes: "#6B3E26" },
  /** The customer who is looking for a shop: a marigold kurta, a bun and a cloth bag. */
  seeker: { skin: "#C98A5B", hair: "#2A1B1A", top: "#F6A21E", legs: "#B8326A", shoes: "#7A3B2A" }
};

function hand(at, skin) {
  const g = new THREE.Group();
  g.add(mesh(ball(0.15), skin), mesh(ball(0.065), skin, V(-0.12, 0.06, 0.05)));
  g.position.copy(at);
  return g;
}

const PEOPLE = {
  body(who) {
    const { skin, top, legs, shoes } = LOOKS[who];
    const g = new THREE.Group();
    for (const side of [-1, 1]) g.add(limb(V(side * 0.21, 0.18, 0), V(side * 0.19, 0.8, 0), 0.17, legs), squashed(mesh(ball(0.2), shoes, V(side * 0.24, 0.1, 0.09)), 0.95, 0.62, 1.4));
    g.add(limb(V(0, 1.75, 0), V(0, 1.95, 0), 0.17, skin));
    if (who === "keeper") {
      const shape = [[0, 0.62], [0.42, 0.62], [0.47, 0.68], [0.48, 0.95], [0.5, 1.3], [0.49, 1.6], [0.4, 1.8], [0.2, 1.9], [0, 1.92]];
      g.add(turned(shape, top));
      // The apron goes round the front, with its strings over the shoulders.
      const front = [[0.5, 0.5], [0.53, 0.52], [0.535, 0.95], [0.545, 1.22]];
      g.add(turned(front, "#1EA83A", -1.25, 2.5), turned([[0.542, 1.2], [0.542, 1.3], [0.528, 1.56], [0.5, 1.58]], "#1EA83A", -0.62, 1.24));
      g.add(mesh(new THREE.TorusGeometry(0.535, 0.028, 12, 64), "#127A28", V(0, 1.22, 0), V(Math.PI / 2, 0, 0)));
      g.add(mesh(box(0.42, 0.26, 0.05, 0.05), "#17922F", V(0, 0.92, 0.53)), mesh(box(0.06, 0.3, 0.05, 0.02), "#FFC928", V(0.1, 1.04, 0.52)));
      for (const side of [-1, 1]) g.add(limb(V(side * 0.27, 1.54, 0.42), V(side * 0.24, 1.86, 0.1), 0.032, "#17922F"));
      // His other arm carries a steel tiffin box.
      g.add(limb(V(-0.5, 1.7, 0.03), V(-0.72, 1.34, 0.08), 0.15, top), limb(V(-0.72, 1.34, 0.08), V(-0.76, 0.98, 0.2), 0.105, skin));
      const steel = (color) => clay(color, { roughness: 0.28, metalness: 0.55, envMapIntensity: 1.3 });
      for (const [y, h] of [[0.32, 0.2], [0.53, 0.18], [0.72, 0.16]]) g.add(mesh(tube(0.2, h), steel("#D9DFE2"), V(-0.78, y, 0.26)), mesh(new THREE.TorusGeometry(0.2, 0.016, 10, 48), steel("#AEB8BD"), V(-0.78, y + h / 2, 0.26), V(Math.PI / 2, 0, 0)));
      g.add(mesh(new THREE.TorusGeometry(0.19, 0.024, 10, 40, Math.PI), steel("#AEB8BD"), V(-0.78, 0.76, 0.26)), hand(V(-0.77, 0.92, 0.26), skin));
      return g;
    }
    g.add(turned([[0, 0.55], [0.56, 0.55], [0.58, 0.6], [0.52, 0.95], [0.45, 1.25], [0.46, 1.55], [0.38, 1.78], [0.18, 1.9], [0, 1.92]], top));
    g.add(mesh(new THREE.TorusGeometry(0.565, 0.035, 12, 64), "#B8326A", V(0, 0.61, 0), V(Math.PI / 2, 0, 0)));
    g.add(mesh(new THREE.TorusGeometry(0.2, 0.03, 12, 48), "#B8326A", V(0, 1.86, 0.03), V(Math.PI / 2 - 0.25, 0, 0)));
    for (let i = 0; i < 3; i++) g.add(mesh(ball(0.03), "#FFF6E8", V(0, 1.66 - i * 0.15, 0.44 + i * 0.012)));
    // Her other arm carries a cloth bag with greens in it.
    g.add(limb(V(-0.46, 1.7, 0.03), V(-0.7, 1.36, 0.06), 0.145, top), limb(V(-0.7, 1.36, 0.06), V(-0.72, 1.06, 0.2), 0.1, skin), hand(V(-0.72, 0.98, 0.24), skin));
    g.add(mesh(new THREE.TorusGeometry(0.16, 0.024, 10, 40, Math.PI), "#8A5A2C", V(-0.74, 0.76, 0.28)));
    for (const [x, y, turn] of [[-0.88, 0.82, 0.35], [-0.76, 0.88, 0.05], [-0.64, 0.82, -0.3]]) g.add(squashed(mesh(ball(0.12), "#4FA24B", V(x, y, 0.22), V(0, 0, turn)), 0.55, 1.5, 0.4));
    g.add(mesh(box(0.5, 0.5, 0.24, 0.09), "#E9D3A6", V(-0.75, 0.52, 0.28)), mesh(box(0.51, 0.09, 0.25, 0.03), "#1E7480", V(-0.75, 0.5, 0.28)));
    return g;
  },
  head(who) {
    const { skin, hair } = LOOKS[who];
    const g = new THREE.Group();
    g.add(squashed(mesh(ball(0.62), skin, V(0, 2.45, 0)), 1, 1.02, 0.96));
    for (const side of [-1, 1]) {
      g.add(squashed(mesh(ball(0.13), skin, V(side * 0.61, 2.4, -0.02)), 0.6, 1, 0.8));
      g.add(squashed(mesh(ball(0.075), clay("#171314", { roughness: 0.25 }), V(side * EYE.x, EYE.y, EYE.z - 0.08)), 1, 1.25, 0.6));
      g.add(mesh(ball(0.02), lit("#FFFFFF"), V(side * EYE.x + 0.025, EYE.y + 0.04, EYE.z - 0.025)));
      g.add(squashed(mesh(ball(0.1), clay(mix(skin, "#F0605A", 0.45), { roughness: 0.9 }), V(side * 0.38, 2.31, 0.445)), 1, 0.7, 0.3));
      g.add(limb(V(side * 0.15, 2.7, 0.55), V(side * 0.31, 2.69, 0.5), who === "keeper" ? 0.032 : 0.022, hair));
    }
    g.add(mesh(ball(0.075), mix(skin, "#8A3B2A", 0.12), V(0, 2.4, 0.6)));
    const smile = mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 40, Math.PI * 0.8), "#7A2A22", V(0, who === "keeper" ? 2.23 : 2.27, 0.565), V(0.12, 0, Math.PI * 1.1));
    g.add(smile);
    // The hair is a cap a little larger than the head, open at the face.
    const cap = mesh(new THREE.SphereGeometry(0.665, 48, 32, 0, Math.PI * 2, 0, 1.45), clay(hair, { roughness: 0.5, side: THREE.DoubleSide }), V(0, 2.47, -0.03), V(-0.52, 0, 0));
    g.add(cap);
    if (who === "keeper") {
      for (const side of [-1, 1]) g.add(squashed(mesh(ball(0.13), hair, V(side * 0.1, 2.31, 0.6), V(0, 0, side * -0.3)), 1.15, 0.42, 0.5));
      for (const [x, y, z, r] of [[-0.3, 2.95, 0.27, 0.19], [-0.08, 3.03, 0.29, 0.2], [0.15, 3.02, 0.25, 0.18], [0.33, 2.93, 0.2, 0.15]]) g.add(squashed(mesh(ball(r), clay(hair, { roughness: 0.5 }), V(x, y, z)), 1.2, 0.75, 1));
    } else {
      for (const side of [-1, 1]) g.add(squashed(mesh(ball(0.3), clay(hair, { roughness: 0.5 }), V(side * 0.27, 2.84, 0.24), V(0, 0, side * -0.5)), 1.25, 0.55, 0.9), mesh(ball(0.045), clay("#FFC928", { roughness: 0.3 }), V(side * 0.63, 2.24, 0.04)));
      g.add(mesh(ball(0.27), clay(hair, { roughness: 0.5 }), V(0.08, 3.16, -0.18)));
      for (let i = 0; i < 9; i++) g.add(mesh(ball(0.065), "#FFF6E8", V(0.08 + Math.cos((i / 9) * 6.28) * 0.24, 3.02 + Math.sin((i / 9) * 6.28) * 0.02, -0.14 + Math.sin((i / 9) * 6.28) * 0.24)));
      g.add(mesh(ball(0.035), "#B8326A", V(0, 2.68, 0.58)));
    }
    return g;
  },
  /** Eyelids, shown for a moment over the open eyes. */
  blink(who) {
    const { skin } = LOOKS[who];
    const g = new THREE.Group();
    for (const side of [-1, 1]) {
      g.add(squashed(mesh(ball(0.105), skin, V(side * EYE.x, EYE.y, EYE.z - 0.06)), 1, 1.15, 0.6));
      g.add(mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 24, Math.PI), "#171314", V(side * EYE.x, EYE.y + 0.01, EYE.z + 0.012), V(0, 0, Math.PI)));
    }
    return g;
  },
  /** The arm that moves: a wave, or a magnifying glass held up to look around. */
  arm(who) {
    const { skin, top } = LOOKS[who];
    const g = new THREE.Group();
    if (who === "keeper") {
      const [elbow, wrist] = [V(0.98, 1.62, 0.12), V(1.16, 2.16, 0.2)];
      g.add(limb(SHOULDER, elbow, 0.155, top), limb(elbow, wrist, 0.105, skin), squashed(mesh(ball(0.17), skin, V(1.2, 2.34, 0.22)), 0.95, 1.05, 0.6));
      g.add(mesh(new THREE.TorusGeometry(0.135, 0.04, 12, 40), top, V(1.0, 1.7, 0.13), V(Math.PI / 2 - 0.2, 0.3, 0)));
      for (const [x, y] of [[1.08, 2.58], [1.18, 2.63], [1.28, 2.61], [1.37, 2.54]]) g.add(limb(V(1.2 + (x - 1.22) * 0.75, 2.4, 0.22), V(x, y, 0.22), 0.047, skin));
      g.add(limb(V(1.1, 2.3, 0.24), V(0.99, 2.42, 0.27), 0.05, skin));
      return g;
    }
    const [elbow, wrist] = [V(0.92, 1.42, 0.3), V(0.78, 1.86, 0.72)];
    g.add(limb(SHOULDER, elbow, 0.145, top), limb(elbow, wrist, 0.1, skin), hand(V(0.75, 1.96, 0.8), skin));
    const glass = new THREE.Group();
    glass.add(limb(V(0, -0.78, 0), V(0, -0.4, 0), 0.05, "#7A3B1E"), mesh(tube(0.045, 0.1), "#D9A300", V(0, -0.36, 0)));
    glass.add(mesh(new THREE.TorusGeometry(0.33, 0.05, 16, 64), clay("#F2B705", { roughness: 0.35 })));
    // What she sees with, larger behind the lens.
    glass.add(mesh(new THREE.CircleGeometry(0.31, 64), clay(mix(skin, "#FFFFFF", 0.22), { roughness: 0.4 }), V(0, 0, -0.02)));
    glass.add(squashed(mesh(ball(0.15), clay("#171314", { roughness: 0.2 }), V(-0.02, 0, -0.02)), 1, 1.22, 0.3), mesh(ball(0.042), lit("#FFFFFF"), V(0.035, 0.08, 0.05)));
    glass.add(limb(V(-0.2, 0.13, 0.03), V(-0.11, 0.21, 0.03), 0.022, lit("#FFFFFF")));
    glass.position.set(0.34, 2.5, 0.92);
    glass.rotation.z = 0.62;
    g.add(glass);
    return g;
  }
};
const FRAME = { w: 3.2, h: 4, y: -0.12 };

// ---------- the camera ----------
const quad = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const whole = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
/**
 * One picture. Each pass moves the sun a little and nudges the camera by part of a pixel, and the
 * average of them all is soft shadows and smooth edges.
 */
function shoot(what, { width, height, view, light = "day", passes = 40, sky = null }) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = { day: 0.3, dusk: 0.3, night: 0.45 }[light];
  scene.background = sky;
  scene.add(what);
  const [sun, fill] = { day: ["#FFF1DC", 1.95], dusk: ["#FFBE8C", 1.7], night: ["#A9B6FF", 0.7] }[light];
  const key = new THREE.DirectionalLight(sun, fill);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  const reach = Math.max(view.w, view.h) * 0.62;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: 60 });
  const around = new THREE.DirectionalLight(light === "night" ? "#7C86D9" : "#DCE8FF", light === "night" ? 0.55 : 0.95);
  around.castShadow = true;
  around.shadow.mapSize.set(1024, 1024);
  around.shadow.bias = -0.0008;
  around.shadow.normalBias = 0.03;
  Object.assign(around.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: 60 });
  scene.add(key, key.target, around, around.target);
  const middle = V(view.x ?? 0, view.y + view.h / 2, 0);
  key.target.position.copy(middle);
  around.target.position.copy(middle);
  const camera = new THREE.OrthographicCamera(-view.w / 2, view.w / 2, view.h / 2, -view.h / 2, 0.1, 80);
  camera.position.copy(middle).add(V(0, Math.sin(PITCH) * 30, Math.cos(PITCH) * 30));
  camera.lookAt(middle);
  renderer.setSize(width, height, false);
  const one = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
  const sum = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType });
  const add = new THREE.ShaderMaterial({ uniforms: { map: { value: one.texture }, share: { value: 1 / passes } }, vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: "uniform sampler2D map; uniform float share; varying vec2 at; void main() { vec4 c = texture2D(map, at); gl_FragColor = vec4(min(c.rgb, 1.6) * c.a, c.a) * share; }", blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
  const show = new THREE.ShaderMaterial({ uniforms: { map: { value: sum.texture } }, vertexShader: add.vertexShader, fragmentShader: "uniform sampler2D map; varying vec2 at; vec3 g(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); } vec3 soft(vec3 c) { return mix(c, .82 + .18 * (1. - exp(-(c - .82) / .18)), step(.82, c)); } void main() { vec4 c = texture2D(map, at); float a = clamp(c.a, 0., 1.); vec3 rgb = a > 0. ? c.rgb / a : vec3(0.); gl_FragColor = vec4(g(soft(rgb)) * a, a); }", blending: THREE.NoBlending, depthTest: false });
  renderer.autoClear = true;
  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(sum);
  renderer.clear();
  const stage = new THREE.Scene();
  stage.add(whole);
  const roll = dice(7);
  for (let i = 0; i < passes; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt((i + 0.5) / passes);
    key.position.copy(middle).add(V(-9 + Math.cos(a) * r * 3.2, 15 + Math.sin(a) * r * 2.4, 15));
    // The sky's own light comes from everywhere above.
    const up = Math.acos(1 - ((i + 0.5) / passes) * 0.92);
    around.position.copy(middle).add(V(Math.sin(up) * Math.cos(a * 1.7) * 22, Math.cos(up) * 22 + 1, Math.abs(Math.sin(up) * Math.sin(a * 1.7)) * 22 + 2));
    camera.setViewOffset(width, height, roll(-0.5, 0.5), roll(-0.5, 0.5), width, height);
    renderer.setRenderTarget(one);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    renderer.setRenderTarget(sum);
    renderer.autoClear = false;
    whole.material = add;
    renderer.render(stage, quad);
  }
  renderer.setRenderTarget(null);
  renderer.autoClear = true;
  whole.material = show;
  renderer.render(stage, quad);
  const url = renderer.domElement.toDataURL("image/png");
  one.dispose();
  sum.dispose();
  scene.traverse((o) => o.geometry?.dispose());
  return url;
}

window.draw = {
  async shop(kind, shut, light, size) {
    const view = { w: 3.8, h: 4.75, y: -0.32 };
    return shoot(await shop(kind, { shut, night: light !== "day" }), { width: Math.round(size * view.w), height: Math.round(size * view.h), view, light, passes: 48 });
  },
  async street(spec, width, height) {
    const h = 11.5;
    const view = { w: (h * width) / height, h, y: -1.15 };
    const made = await street({ ...spec, view });
    return shoot(together(made), { width, height, view, light: spec.light, passes: 40, sky: made.userData.sky });
  },
  async piece(name, size) {
    if (GRAINS[name]) return grains(size, ...GRAINS[name]);
    return shoot(PIECES[name](), { width: size, height: size, view: { w: 1.8, h: 1.8, y: -0.9 }, light: "day", passes: 40 });
  },
  async festoon(name, size, on, colors) {
    const g = new THREE.Group();
    // Three in a row, so the middle one has its neighbours' halves at both ends.
    for (const at of [-HANG, 0, HANG]) {
      const one = new THREE.Group();
      FESTOONS[name](one, dice(5), on, colors);
      one.position.x = at - HANG / 2;
      g.add(one);
    }
    const view = { w: HANG, h: 1.25, y: -1.17 };
    return shoot(g, { width: size * HANG, height: Math.round(size * view.h), view, light: "day", passes: 40 });
  },
};
/** One layer of a person; they all share one frame, so they stand on top of each other. */
window.draw.person = (who, layer, size, passes = 48) => {
  const made = PEOPLE[layer](who);
  if (layer === "body") {
    // A soft patch where they stand, that ends inside the frame.
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const p = c.getContext("2d");
    const soft = p.createRadialGradient(64, 64, 12, 64, 64, 64);
    soft.addColorStop(0, "rgba(20, 16, 30, 0.5)");
    soft.addColorStop(1, "rgba(20, 16, 30, 0)");
    p.fillStyle = soft;
    p.fillRect(0, 0, 128, 128);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(-0.06, 0.005, 0.1);
    made.add(ground);
  }
  return shoot(made, { width: Math.round(size * FRAME.w), height: Math.round(size * FRAME.h), view: FRAME, light: "day", passes });
};
window.pieces = [...Object.keys(PIECES), ...Object.keys(GRAINS)];
window.ready = true;
