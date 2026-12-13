import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChanges, runMutation, type Actor, type Mutation, type MutationName, type MutationArgs, type World } from "./model";
import { seedWorld } from "./seed";

const NOW = Date.parse("2026-11-26T04:30:00Z");
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const admin: Actor = { role: "admin", shopId: null, device: "admin-web" };
let n = 0;
function run<N extends MutationName>(world: World, actor: Actor, name: N, args: MutationArgs[N]): World {
  const m = { id: `t${++n}`, name, args, at: NOW } as Mutation;
  const draft = runMutation(world, m, actor, NOW);
  return applyChanges(world, draft.changes);
}

test("an approved shop's new name waits for the team; hours change at once", () => {
  let world = seedWorld(NOW);
  assert.equal(world.shops.s_sai.status, "APPROVED");
  const name = world.shops.s_sai.name;
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { name: "Sri Sai Tiffin Centre", hours: "7 am to 10 pm" } });
  assert.equal(world.shops.s_sai.name, name);
  assert.equal(world.shops.s_sai.hours, "7 am to 10 pm");
  assert.deepEqual(world.shops.s_sai.pendingChange?.patch, { name: "Sri Sai Tiffin Centre", local: "శ్రీ సాయి టిఫిన్ సెంటర్" });
  // A second request adds to the first.
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { address: "Shop 9, MG Road, Vijayawada" } });
  assert.deepEqual(world.shops.s_sai.pendingChange?.patch, { name: "Sri Sai Tiffin Centre", local: "శ్రీ సాయి టిఫిన్ సెంటర్", address: "Shop 9, MG Road, Vijayawada" });
  // The owner can't approve their own change.
  assert.throws(() => run(world, owner, "shop.change", { shopId: "s_sai", decision: "APPROVED" }), /VyapaarMate team/);
  world = run(world, admin, "shop.change", { shopId: "s_sai", decision: "APPROVED" });
  assert.equal(world.shops.s_sai.name, "Sri Sai Tiffin Centre");
  assert.equal(world.shops.s_sai.local, "శ్రీ సాయి టిఫిన్ సెంటర్");
  assert.equal(world.shops.s_sai.address, "Shop 9, MG Road, Vijayawada");
  assert.equal(world.shops.s_sai.pendingChange, null);
});

test("an owner never writes the name in the shop's language: it comes from the name, and the team fixes its spelling", () => {
  let world = seedWorld(NOW);
  const local = world.shops.s_sai.local;
  // A blank or hand-typed local name is replaced by the one written from the new name.
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { name: "PSHR INNOVEX", local: "" } });
  assert.deepEqual(world.shops.s_sai.pendingChange?.patch, { name: "PSHR INNOVEX", local: "పీఎస్‌హెచ్ఆర్ ఇన్నోవెక్స్" });
  // The local name alone can't be changed by the owner.
  assert.throws(() => run(seedWorld(NOW), owner, "shop.update", { shopId: "s_sai", patch: { local: "శ్రీ సాయి" } }), /Nothing changed/);
  // The team corrects the spelling as it approves; only the team can.
  assert.throws(() => run(world, owner, "shop.change", { shopId: "s_sai", decision: "WITHDRAWN", local: "x" }), /team/);
  world = run(world, admin, "shop.change", { shopId: "s_sai", decision: "APPROVED", local: "పి.ఎస్.హెచ్.ఆర్ ఇన్నోవెక్స్" });
  assert.equal(world.shops.s_sai.name, "PSHR INNOVEX");
  assert.equal(world.shops.s_sai.local, "పి.ఎస్.హెచ్.ఆర్ ఇన్నోవెక్స్");
  assert.notEqual(world.shops.s_sai.local, local);
  assert.equal(world.shops.s_sai.pendingChange, null);
});

test("the team declines with a reason, and the owner can withdraw a request", () => {
  let world = seedWorld(NOW);
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { upi: "newshop@okaxis" } });
  assert.throws(() => run(world, admin, "shop.change", { shopId: "s_sai", decision: "REJECTED" }), /Say why/);
  world = run(world, admin, "shop.change", { shopId: "s_sai", decision: "REJECTED", note: "The UPI ID is in another name" });
  assert.equal(world.shops.s_sai.pendingChange?.declined, true);
  assert.notEqual(world.shops.s_sai.upi, "newshop@okaxis");
  assert.throws(() => run(world, admin, "shop.change", { shopId: "s_sai", decision: "APPROVED" }), /no change waiting/);
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { upi: "sai@okaxis" } });
  assert.deepEqual(world.shops.s_sai.pendingChange?.patch, { upi: "sai@okaxis" });
  world = run(world, owner, "shop.change", { shopId: "s_sai", decision: "WITHDRAWN" });
  assert.equal(world.shops.s_sai.pendingChange, null);
});

test("a shop still waiting for approval edits its details directly; unchanged values ask nothing", () => {
  let world = seedWorld(NOW);
  const pending = Object.values(world.shops).find((s) => s.status === "PENDING")!;
  const self: Actor = { role: "owner", shopId: pending.id, device: "p" };
  world = run(world, self, "shop.update", { shopId: pending.id, patch: { name: "New Name Stores" } });
  assert.equal(world.shops[pending.id].name, "New Name Stores");
  assert.throws(() => run(world, owner, "shop.update", { shopId: "s_sai", patch: { name: world.shops.s_sai.name } }), /Nothing changed/);
});

test("the team approves only the request it looked at, not one the owner replaced since", () => {
  let world = seedWorld(NOW);
  const at = (t: number) => (m: Mutation) => applyChanges(world, runMutation(world, { ...m, at: t }, m.name === "shop.change" ? admin : owner, t).changes);
  world = at(NOW)({ id: "c1", name: "shop.update", args: { shopId: "s_sai", patch: { name: "Sri Sai Meals" } }, at: NOW } as Mutation);
  const seen = world.shops.s_sai.pendingChange!.at;
  world = at(NOW + 60_000)({ id: "c2", name: "shop.update", args: { shopId: "s_sai", patch: { name: "Sai Tiffins and Meals" } }, at: NOW } as Mutation);
  assert.throws(() => at(NOW + 90_000)({ id: "c3", name: "shop.change", args: { shopId: "s_sai", decision: "APPROVED", at: seen }, at: NOW } as Mutation), /changed its request/);
  world = at(NOW + 120_000)({ id: "c4", name: "shop.change", args: { shopId: "s_sai", decision: "APPROVED", at: world.shops.s_sai.pendingChange!.at }, at: NOW } as Mutation);
  assert.equal(world.shops.s_sai.name, "Sai Tiffins and Meals");
});
