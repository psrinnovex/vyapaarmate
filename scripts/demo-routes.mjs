#!/usr/bin/env node
/**
 * The demo copies of the console and shop pages (features/sync/demo-scope.ts).
 *
 * Every page and layout below is repeated under app/(demo)/demo as a one-line file that re-exports
 * the real one, so /demo/console/orders shows the same screen as /console/orders. The copy opens on
 * sample data in the visitor's browser; the real page stays on real data and real sign-in.
 *
 *   node scripts/demo-routes.mjs          write the copies and remove any left over
 *   node scripts/demo-routes.mjs --check  fail when a copy is missing, changed or left over (the build runs this)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEMO_DIR = "app/(demo)/demo";

/** What the demo copies: the whole console, the customer pages, and the console's full-screen boards */
const SOURCES = [
  // The demo has no sign-in (features/sync/demo-scope.ts): its visitor is already the sample owner
  { dir: "app/console", skip: ["(bare)/sign-in"] },
  // ...and a sample customer, so no sign-in, new account, password reset or account deletion either
  { dir: "app/(shop)", skip: ["reset-password", "signin", "signup", "me/delete"] },
  // Payments (pay, invoice) and maintenance are real pages only
  { dir: "app/(bare)", only: ["layout.tsx", "console/layout.tsx", "console/kitchen/page.tsx", "console/waiting-room/page.tsx"] }
];

/** The demo layout and its client gate are written by hand, not copied */
const OWN = ["layout.tsx", "demo-gate.tsx"];

const ROUTE_FILES = new Set(["page.tsx", "layout.tsx", "loading.tsx", "error.tsx", "not-found.tsx", "template.tsx"]);

const posix = (path) => path.split(sep).join("/");

function walk(dir) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? walk(path) : [path];
  });
}

/** The real route files the demo copies, as paths from the repository root */
export function demoSources() {
  return SOURCES.flatMap(({ dir, skip = [], only }) =>
    walk(dir).filter((path) => {
      const rest = path.slice(dir.length + 1);
      const name = rest.split("/").pop();
      if (!ROUTE_FILES.has(name)) {
        if (name.endsWith(".ts") && !only) throw new Error(`${path}: the demo cannot copy this file; leave its folder out in scripts/demo-routes.mjs`);
        return false;
      }
      if (only) return only.includes(rest);
      return !skip.some((s) => rest === s || rest.startsWith(`${s}/`));
    })
  ).sort();
}

/** Where a real route file's demo copy goes: app/console/(main)/page.tsx -> app/(demo)/demo/console/(main)/page.tsx */
export const copyPath = (source) => `${DEMO_DIR}/${source.slice("app/".length)}`;

/** The copy's text: the real file's default export, and its title for pages (layouts keep the demo's own) */
export function copyText(source) {
  const text = readFileSync(join(root, source), "utf8");
  const page = source.endsWith("/page.tsx");
  const names = ["default"];
  if (page && /^export (const|let) metadata\b/m.test(text)) names.push("metadata");
  if (page && /^export (async )?function generateMetadata\b/m.test(text)) names.push("generateMetadata");
  const from = `@/${source.replace(/\.tsx$/, "")}`;
  return `// The demo copy of ${source}, written by scripts/demo-routes.mjs: do not edit\nexport { ${names.join(", ")} } from "${from}";\n`;
}

/** The real addresses the demo has a copy of, with [param] segments as written: /console/orders/[id] */
export function demoAddresses() {
  return demoSources()
    .filter((source) => source.endsWith("/page.tsx"))
    .map((source) =>
      `/${source.slice("app/".length, -"/page.tsx".length)}`
        .split("/")
        .filter((part) => !/^\(.*\)$/.test(part))
        .join("/")
        .replace(/\/$/, "") || "/"
    )
    .sort();
}

/** Copies to write, copies that differ and files under the demo folder that no longer belong */
export function demoPlan() {
  const want = new Map(demoSources().map((source) => [copyPath(source), copyText(source)]));
  const have = walk(DEMO_DIR).filter((path) => !OWN.includes(posix(relative(DEMO_DIR, path))));
  const stale = have.filter((path) => !want.has(path));
  const write = [...want].filter(([path, text]) => !existsSync(join(root, path)) || readFileSync(join(root, path), "utf8") !== text);
  return { write, stale, count: want.size };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const plan = demoPlan();
  if (process.argv.includes("--check")) {
    const wrong = [...plan.write.map(([path]) => path), ...plan.stale];
    if (wrong.length) {
      console.error(`[demo-routes] The demo copies are out of date; run node scripts/demo-routes.mjs and commit:\n  ${wrong.join("\n  ")}`);
      process.exit(1);
    }
    console.log(`[demo-routes] ${plan.count} demo copies match the real pages.`);
  } else {
    for (const [path, text] of plan.write) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    for (const path of plan.stale) {
      rmSync(join(root, path));
      // Folders the removed copy leaves empty go too
      for (let dir = dirname(join(root, path)); dir !== join(root, DEMO_DIR) && !readdirSync(dir).length; dir = dirname(dir)) rmSync(dir, { recursive: true });
    }
    console.log(`[demo-routes] ${plan.write.length} written, ${plan.stale.length} removed, ${plan.count} in all.`);
  }
}
