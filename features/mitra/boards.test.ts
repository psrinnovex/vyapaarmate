import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The website's Mitra boards read the owner's synced rows, so each must sit inside the owner's sync
 * (mitraBoard), and each page must stay a server module so its title reaches the browser tab.
 */
const CONSOLE = join(process.cwd(), "screens/console");
const PARTS = join(CONSOLE, "parts");

test("every Mitra page keeps its title on the server", () => {
  const pages = readdirSync(CONSOLE).filter((f) => /^AI\d+-.*\.tsx$/.test(f));
  assert.ok(pages.length >= 11);
  for (const f of pages) {
    const text = readFileSync(join(CONSOLE, f), "utf8");
    assert.ok(!/^\s*["']use client["']/.test(text), `${f} must not be a client module`);
    assert.match(text, /export const title = "/, `${f} exports its title`);
  }
});

test("every board that reads synced rows is wrapped in the owner's sync", () => {
  for (const f of readdirSync(PARTS).filter((n) => n.endsWith(".tsx") && n !== "mitra-live.tsx")) {
    const text = readFileSync(join(PARTS, f), "utf8");
    if (!/=\s*(useMitraLive|useAsk)\(/.test(text)) continue;
    assert.match(text, /mitraBoard\(/, `${f} exports its board through mitraBoard`);
  }
});
