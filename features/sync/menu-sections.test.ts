import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChanges, inSection, runMutation, type Actor, type Mutation, type MutationArgs, type MutationName, type World } from "./model";
import { seedWorld } from "./seed";

const NOW = Date.parse("2026-11-26T04:30:00Z");
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const stranger: Actor = { role: "owner", shopId: "s_glow", device: "salon-phone" };
let n = 0;
function run<N extends MutationName>(world: World, actor: Actor, name: N, args: MutationArgs[N]): World {
  const m = { id: `m${++n}`, name, args, at: NOW } as Mutation;
  return applyChanges(world, runMutation(world, m, actor, NOW).changes);
}
const sections = (world: World) => Object.values(world.categories).filter((c) => c.shopId === "s_sai").sort((a, b) => a.sort - b.sort);

test("sections the owner adds, renames and orders are the shop's, for every device and customer", () => {
  let world = seedWorld(NOW);
  const before = sections(world).length;
  world = run(world, owner, "category.add", { shopId: "s_sai", name: "Evening specials" });
  const added = sections(world).at(-1)!;
  assert.equal(added.name, "Evening specials");
  assert.equal(sections(world).length, before + 1);
  assert.throws(() => run(world, owner, "category.add", { shopId: "s_sai", name: "evening SPECIALS" }), /already a category/);
  assert.throws(() => run(world, stranger, "category.add", { shopId: "s_sai", name: "Sweets" }));
  world = run(world, owner, "category.update", { categoryId: added.id, name: "Night specials" });
  assert.equal(world.categories[added.id].name, "Night specials");
  const ids = sections(world).map((c) => c.id).reverse();
  world = run(world, owner, "category.order", { shopId: "s_sai", ids });
  assert.deepEqual(sections(world).map((c) => c.id), ids);
});

test("an item can show in more than one section", () => {
  let world = seedWorld(NOW);
  world = run(world, owner, "category.add", { shopId: "s_sai", name: "Breakfast combos" });
  const combos = sections(world).at(-1)!;
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai")!;
  world = run(world, owner, "item.update", { itemId: item.id, patch: { alsoIn: [combos.id, item.categoryId, combos.id] } });
  // its own section and repeats are dropped
  assert.deepEqual(world.items[item.id].alsoIn, [combos.id]);
  assert.ok(inSection(world.items[item.id], combos.id));
  assert.ok(inSection(world.items[item.id], item.categoryId));
  const glowSection = Object.values(world.categories).find((c) => c.shopId === "s_glow")!;
  assert.throws(() => run(world, owner, "item.update", { itemId: item.id, patch: { alsoIn: [glowSection.id] } }), /categor/);
  world = run(world, owner, "item.add", { shopId: "s_sai", categoryId: item.categoryId, name: "Mini tiffin", price: 6000, food: "VEG", alsoIn: [combos.id] });
  const mini = Object.values(world.items).find((i) => i.name === "Mini tiffin")!;
  assert.deepEqual(mini.alsoIn, [combos.id]);
  // a section still holding its own items stays; one only listed in goes, and the lists forget it
  assert.throws(() => run(world, owner, "category.remove", { categoryId: item.categoryId }), /Move/);
  world = run(world, owner, "category.remove", { categoryId: combos.id });
  assert.equal(world.categories[combos.id], undefined);
  assert.deepEqual(world.items[mini.id].alsoIn, []);
});
