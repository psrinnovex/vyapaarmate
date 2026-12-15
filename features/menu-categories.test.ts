import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORY_IDEAS, categoryExample, categoryIdeas, categoryProblem, menuFilters, menuGroups, stockLine } from "./menu-categories";
import type { Item, ShopKind } from "./sync/model";

const KINDS: ShopKind[] = ["tiffin", "kitchen", "bakery", "kirana", "salon", "clinic"];

const item = (id: string, categoryId: string, extra: Partial<Item> = {}): Item => ({ id, shopId: "s", categoryId, name: id, price: 1000, available: true, stock: null, sold: 0, ...extra });
const sections = [
  { id: "k1", name: "Staples" },
  { id: "k2", name: "Snacks" },
  { id: "k3", name: "Dairy" }
];
const items = [
  item("Rice 5 kg", "k1"),
  item("Atta 5 kg", "k1", { stock: 0, sold: 6 }),
  item("Chips", "k2", { available: false }),
  item("Combo pack", "k2", { alsoIn: ["k1"] }),
  // its category is gone (an older menu): still listed, never hidden
  item("Old soap", "k_gone")
];

test("every kind of shop gets its own common categories", () => {
  for (const kind of KINDS) assert.ok(CATEGORY_IDEAS[kind].length >= 5, kind);
  assert.equal(categoryExample("kirana"), "Staples");
  assert.equal(categoryExample("salon"), "Hair");
  assert.equal(categoryExample("clinic"), "Consultations");
  assert.equal(categoryExample("tiffin"), "Breakfast");
  assert.equal(categoryExample("kitchen"), "Starters");
  assert.equal(categoryExample("bakery"), "Cakes");
});

test("ideas leave out categories the shop already has", () => {
  const ideas = categoryIdeas("kirana", [" staples ", "SNACKS"]);
  assert.ok(!ideas.includes("Staples") && !ideas.includes("Snacks"));
  assert.equal(ideas.length, 6);
  assert.equal(categoryExample("kirana", ["Staples"]), "Rice and atta");
  // with every idea taken, the example is still a real one
  assert.equal(categoryExample("clinic", [...CATEGORY_IDEAS.clinic]), "Consultations");
  assert.deepEqual(categoryIdeas("clinic", [...CATEGORY_IDEAS.clinic]), []);
});

test("a category name is checked the same way on every screen", () => {
  assert.equal(categoryProblem("x", [], "Hair"), "Name the category, like Hair");
  assert.equal(categoryProblem("a".repeat(41), [], "Hair"), "Keep it under 40 letters");
  assert.equal(categoryProblem(" hair ", ["Hair"], "Skin"), "hair is already a category");
  assert.equal(categoryProblem("Beard", ["Hair"], "Skin"), "");
});

test("the menu shows every category, empty ones too, and items with no category", () => {
  const { groups, loose } = menuGroups(items, [...sections], {});
  assert.deepEqual(
    groups.map((g) => [g.name, g.items.map((i) => i.id), g.count, g.out]),
    [
      ["Staples", ["Rice 5 kg", "Atta 5 kg", "Combo pack"], 3, 1],
      ["Snacks", ["Chips", "Combo pack"], 2, 1],
      ["Dairy", [], 0, 0]
    ]
  );
  assert.deepEqual(loose.map((i) => i.id), ["Old soap"]);
});

test("searching hides categories with no match and keeps the counts", () => {
  const { groups, loose } = menuGroups(items, sections, { query: "  ATTA " });
  assert.deepEqual(groups.map((g) => [g.name, g.items.map((i) => i.id), g.count]), [["Staples", ["Atta 5 kg"], 3]]);
  assert.deepEqual(loose, []);
});

test("a category filter shows that category alone, and sold out shows what has run out", () => {
  const one = menuGroups(items, sections, { filter: "k3" });
  assert.deepEqual(one.groups.map((g) => g.name), ["Dairy"]);
  assert.deepEqual(one.loose, []);
  const out = menuGroups(items, sections, { filter: "out" });
  assert.deepEqual(out.groups.map((g) => [g.name, g.items.map((i) => i.id)]), [["Staples", ["Atta 5 kg"]], ["Snacks", ["Chips"]]]);
  // a filter for a category that is gone shows the whole menu
  assert.equal(menuGroups(items, sections, { filter: "k_gone" }).groups.length, 3);
});

test("filters name every category in order, and sold out only when something is", () => {
  assert.deepEqual(menuFilters(items, sections), [
    { id: "all", label: "All" },
    { id: "k1", label: "Staples" },
    { id: "k2", label: "Snacks" },
    { id: "k3", label: "Dairy" },
    { id: "out", label: "2 sold out", tone: "bad" }
  ]);
  assert.deepEqual(
    menuFilters([item("Rice", "k1")], sections).map((f) => f.id),
    ["all", "k1", "k2", "k3"]
  );
});

test("each category says how many items it has and how many are sold out", () => {
  assert.equal(stockLine({ count: 0, out: 0 }), "No items yet");
  assert.equal(stockLine({ count: 1, out: 0 }), "1 item");
  assert.equal(stockLine({ count: 3, out: 1 }), "3 items, 1 sold out");
  assert.equal(stockLine({ count: 2, out: 2 }), "2 items, all sold out");
});
