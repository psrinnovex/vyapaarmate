import { test } from "node:test";
import assert from "node:assert/strict";
import { addPasted, inDraft, itemCount, unmarked, itemProblem, nameProblem, paiseOf, priceProblem, putItem, removeItem, saveDraft, sectionProblem, starterDraft, type MenuDraft, type MenuWriter } from "./menu-draft";
import { applyChanges, runMutation, type Actor, type Mutation, type ShopKind, type World } from "./sync/model";
import { seedWorld } from "./sync/seed";

const NOW = Date.parse("2026-12-14T04:30:00Z");

/** A shop that has just joined: its own copy of a demo shop, with only the section the server makes. */
function newShop(kind: ShopKind = "tiffin"): { world: World; writer: MenuWriter; actor: Actor } {
  const seeded = seedWorld(NOW);
  let world: World = {
    ...seeded,
    shops: { ...seeded.shops, s_new: { ...seeded.shops.s_sai, id: "s_new", slug: "new-tiffins", name: "New Tiffins", kind } },
    categories: { ...seeded.categories, k_new: { id: "k_new", shopId: "s_new", name: "Menu", sort: 1 } }
  };
  const actor: Actor = { role: "owner", shopId: "s_new", device: "new-phone" };
  let n = 0;
  const writer: MenuWriter = {
    mutate(name, args) {
      try {
        const m = { id: `m${++n}`, name, args, at: NOW } as Mutation;
        world = applyChanges(world, runMutation(world, m, actor, NOW).changes);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: (error as Error).message };
      }
    },
    world: () => world
  };
  return { get world() { return world; }, writer, actor };
}

const draftOf = (...sections: [string, [string, number, ("VEG" | "EGG" | "NON_VEG")?, string?][]][]): MenuDraft => ({
  sections: sections.map(([name, items], i) => ({ key: `s${i}`, name, items: items.map(([n, price, food, photo], j) => ({ key: `i${i}${j}`, name: n, price, food, photo })) }))
});

test("prices are read in rupees and kept in paise", () => {
  assert.equal(paiseOf("80"), 8000);
  assert.equal(paiseOf("₹1,250"), 125000);
  assert.equal(paiseOf("49.50"), 4950);
  assert.equal(paiseOf("Rs 40"), 4000);
  assert.equal(paiseOf("eighty"), null);
  assert.equal(paiseOf(""), null);
});

test("an item needs a name and a price from ₹1", () => {
  assert.equal(itemProblem("Idli", 4000), null);
  assert.match(itemProblem("I", 4000) ?? "", /Name the item/);
  assert.match(itemProblem("Idli", null) ?? "", /price in rupees/);
  assert.match(itemProblem("Idli", 50) ?? "", /₹1 or more/);
});

test("section names are needed and not repeated", () => {
  const d = draftOf(["Breakfast", []], ["Meals", []]);
  assert.equal(sectionProblem(d, "s1", "Meals"), null);
  assert.match(sectionProblem(d, "s1", " breakfast ") ?? "", /already a category/);
  assert.match(sectionProblem(d, "s1", "M") ?? "", /Name the category/);
});

test("items are added, changed in place and removed", () => {
  let d = starterDraft(false);
  const key = d.sections[0].key;
  d = putItem(d, key, { key: "a", name: "Idli", price: 4000, food: "VEG" });
  d = putItem(d, key, { key: "b", name: "Egg dosa", price: 7000, food: "EGG" });
  d = putItem(d, key, { key: "a", name: "Idli, 2 pieces", price: 4500, food: "VEG" });
  assert.deepEqual(d.sections[0].items.map((i) => [i.name, i.price]), [["Idli, 2 pieces", 4500], ["Egg dosa", 7000]]);
  d = removeItem(d, key, "b");
  assert.equal(itemCount(d), 1);
});

test("a pasted list joins a section, leaving out names already in the draft", () => {
  const d = draftOf(["Breakfast", [["Idli", 4000, "VEG"]]], ["Snacks", [["Samosa", 2000, "VEG"]]]);
  const { draft, added } = addPasted(d, "s0", [{ name: "idli", price: 4000 }, { name: "Vada", price: 3000 }, { name: "Poori", price: 0 }, { name: "samosa", price: 2000 }], true);
  assert.equal(added, 1);
  assert.deepEqual(draft.sections[0].items.map((i) => i.name), ["Idli", "Vada"]);
});

test("pasted items take the mark their name points to, and the rest wait for the owner", () => {
  const { draft } = addPasted(draftOf(["Menu", []]), "s0", [{ name: "Chicken biryani", price: 22000 }, { name: "Egg dosa", price: 6000 }, { name: "Masala dosa", price: 5000 }, { name: "Chocolate cake", price: 40000 }], true);
  assert.deepEqual(draft.sections[0].items.map((i) => [i.name, i.food ?? null]), [["Chicken biryani", "NON_VEG"], ["Egg dosa", "EGG"], ["Masala dosa", "VEG"], ["Chocolate cake", null]]);
  assert.deepEqual(unmarked(draft).map((i) => i.name), ["Chocolate cake"]);
  const salon = addPasted(draftOf(["Haircuts", []]), "s0", [{ name: "Haircut", price: 15000 }], false);
  assert.equal(salon.draft.sections[0].items[0].food, undefined);
});

test("a food shop's item without a mark is not put on the menu as veg", () => {
  const shop = newShop();
  const r = saveDraft(shop.writer, "s_new", draftOf(["Bakes", [["Plum cake", 30000], ["Chicken puff", 4000]]]), { food: true });
  assert.equal(r.added, 0);
  assert.match(r.error ?? "", /Mark Plum cake as veg, egg or non-veg/);
  const named = saveDraft(newShop().writer, "s_new", draftOf(["Bakes", [["Chicken puff", 4000]]]), { food: true });
  assert.deepEqual(named, { added: 1, error: null });
});

test("a name is checked across every section, and the name and the price each say what is wrong", () => {
  const d = draftOf(["Breakfast", [["Idli", 4000, "VEG"]]], ["Snacks", []]);
  assert.equal(inDraft(d, " IDLI "), true);
  assert.equal(inDraft(d, "Idli", "i00"), false, "the item itself doesn't count");
  assert.match(nameProblem("") ?? "", /Name the item/);
  assert.equal(nameProblem("Vada"), null);
  assert.match(priceProblem(paiseOf("1,50,000")) ?? "", /under ₹1,00,000/);
  assert.equal(starterDraft(true).sections[0].name, "Services");
  assert.equal(starterDraft(true).sections[0].key, starterDraft(false).sections[0].key, "the starter key is fixed");
});

test("a new shop's draft becomes its sections and items, with marks and photos", () => {
  const shop = newShop();
  const draft = draftOf(["Breakfast", [["Idli", 4000, "VEG", "m_aaaaaaaaaaaaaaaa.800x600.d4cfc4"], ["Egg dosa", 7000, "EGG"]]], ["Meals", [["Chicken biryani", 22000, "NON_VEG"]]], ["Empty", []]);
  const kept: string[] = [];
  const r = saveDraft(shop.writer, "s_new", draft, { food: true, photoOf: (p) => p ?? undefined, kept: (item) => kept.push(item.name) });
  assert.deepEqual(r, { added: 3, error: null });
  const sections = Object.values(shop.world.categories).filter((c) => c.shopId === "s_new").sort((a, b) => a.sort - b.sort);
  assert.deepEqual(sections.map((c) => c.name), ["Breakfast", "Meals"], "the first section takes the first name; an empty section isn't made");
  const items = Object.values(shop.world.items).filter((i) => i.shopId === "s_new");
  const byName = Object.fromEntries(items.map((i) => [i.name, i]));
  assert.equal(byName["Idli"].food, "VEG");
  assert.equal(byName["Idli"].photo, "m_aaaaaaaaaaaaaaaa.800x600.d4cfc4");
  assert.equal(byName["Egg dosa"].food, "EGG");
  assert.equal(byName["Chicken biryani"].food, "NON_VEG");
  assert.equal(byName["Chicken biryani"].categoryId, sections[1].id);
  assert.deepEqual(kept, ["Idli", "Egg dosa", "Chicken biryani"]);
});

test("saving again adds nothing twice", () => {
  const shop = newShop();
  const draft = draftOf(["Breakfast", [["Idli", 4000, "VEG"]]]);
  saveDraft(shop.writer, "s_new", draft, { food: true });
  const again = saveDraft(shop.writer, "s_new", draft, { food: true });
  assert.deepEqual(again, { added: 0, error: null });
  assert.equal(Object.values(shop.world.items).filter((i) => i.shopId === "s_new").length, 1);
});

test("a service business gets no food marks, and a photo the server can't keep is left off", () => {
  const shop = newShop("salon");
  const draft = draftOf(["Haircuts", [["Haircut", 15000, undefined, "data:image/webp;base64,AAAA"]]]);
  const r = saveDraft(shop.writer, "s_new", draft, { food: false, photoOf: (p) => (p && !p.startsWith("data:") ? p : undefined) });
  assert.equal(r.added, 1);
  const item = Object.values(shop.world.items).find((i) => i.shopId === "s_new");
  assert.equal(item?.food, undefined);
  assert.equal(item?.photo, undefined);
});

test("a refused item stops the save and says why", () => {
  const shop = newShop();
  const r = saveDraft(shop.writer, "s_new", draftOf(["Breakfast", [["Idli", 50, "VEG"]]]), { food: true });
  assert.equal(r.added, 0);
  assert.match(r.error ?? "", /₹1 or more/);
});

test("a name already on the menu in another section is left out, not refused", () => {
  const shop = newShop();
  const r = saveDraft(shop.writer, "s_new", draftOf(["Breakfast", [["Idli", 4000, "VEG"]]], ["Evening", [["idli", 4500, "VEG"], ["Vada", 3000, "VEG"]]]), { food: true });
  assert.deepEqual(r, { added: 2, error: null });
  assert.deepEqual(Object.values(shop.world.items).filter((i) => i.shopId === "s_new").map((i) => i.name).sort(), ["Idli", "Vada"]);
});
