import { test } from "node:test";
import assert from "node:assert/strict";
import { areasOf, distanceKm, inIndia, mapLinkOf, MAX_REACH_KM, matchAreas, parsePin, reachOf, roundNear, ROUNDING_KM, withinReach } from "./geo";
import { applyChanges, runMutation, type Actor, type Mutation } from "./sync/model";
import { seedWorld } from "./sync/seed";

const NOW = Date.parse("2026-11-26T04:30:00Z");
const benz = { lat: 16.4995, lng: 80.6564 };
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const admin: Actor = { role: "admin", shopId: null, device: "team" };

test("distance: Benz Circle to Vijayawada railway station is about 3.4 km", () => {
  const km = distanceKm(benz, { lat: 16.5176, lng: 80.6194 });
  assert.ok(km > 3.6 && km < 4.6, `got ${km}`);
  assert.equal(distanceKm(benz, benz), 0);
});

test("reach: up to 15 km, 10 by default, nobody reached without a pin", () => {
  assert.equal(MAX_REACH_KM, 15);
  assert.equal(reachOf({}), 10);
  assert.equal(reachOf({ reachKm: 40 }), 15, "a reach above the limit counts as 15");
  assert.equal(reachOf({ reachKm: 3 }), 3);
  const shop = { geo: benz, reachKm: 10 };
  const nine = { lat: benz.lat + 9 / 111, lng: benz.lng };
  const twelve = { lat: benz.lat + 12 / 111, lng: benz.lng };
  assert.equal(withinReach(shop, nine), true);
  assert.equal(withinReach(shop, twelve), false, "12 km is outside a 10 km reach");
  assert.equal(withinReach({ geo: benz, reachKm: 15 }, twelve), true);
  assert.equal(withinReach({ geo: benz, reachKm: 99 }, { lat: benz.lat + 16 / 111, lng: benz.lng }), false, "never beyond 15 km");
  assert.equal(withinReach({ geo: null }, benz), false);
  assert.equal(withinReach(shop, null), false);
});

test("rounding: the server's rounded place never drops a shop the exact place reaches", () => {
  for (let i = 0; i < 400; i++) {
    const here = { lat: 12.9 + (i % 20) * 0.0037, lng: 77.5 + Math.floor(i / 20) * 0.0041 };
    const near = roundNear(here);
    assert.ok(distanceKm(here, near) <= ROUNDING_KM, "rounding moves a place less than the margin");
    const shop = { geo: { lat: here.lat + 0.05, lng: here.lng + 0.06 }, reachKm: 10 };
    if (withinReach(shop, here)) assert.equal(withinReach(shop, near, ROUNDING_KM), true);
  }
});

test("pins: coordinates and Google Maps links, India only", () => {
  assert.deepEqual(parsePin("16.4995, 80.6564"), benz);
  assert.deepEqual(parsePin("16.4995 80.6564"), benz);
  assert.deepEqual(parsePin("https://www.google.com/maps/place/Benz+Circle/@16.4995,80.6564,17z/data=x"), benz);
  assert.deepEqual(parsePin("https://maps.google.com/?q=16.4995,80.6564"), benz);
  assert.deepEqual(parsePin("https://www.google.com/maps/place/x/data=!4m6!3m5!1s0x0:0x0!8m2!3d16.4995!4d80.6564"), benz);
  assert.equal(parsePin("51.5072, -0.1276"), null, "London is not in India");
  assert.equal(parsePin("80.6564, 16.4995"), null, "swapped numbers are refused");
  assert.equal(parsePin("Benz Circle"), null);
  assert.equal(inIndia({ lat: 28.61, lng: 77.21 }), true);
  // What a short link opens to: a dropped pin's search page, or a place named by its numbers.
  assert.deepEqual(parsePin("https://www.google.com/maps/search/16.4995,+80.6564?entry=tts&g_ep=EgoyMDI1"), benz);
  assert.deepEqual(parsePin("https://www.google.com/maps/place/16.4995,80.6564/data=!4m2"), benz);
  assert.deepEqual(parsePin("https://www.google.com/maps/search/?api=1&query=16.4995%2C80.6564"), benz);
  assert.equal(parsePin("https://maps.app.goo.gl/AKr1XE5PbZq8uYxN7"), null, "a short link holds no numbers itself");
  assert.equal(parsePin("100% sure %E0%A4"), null, "a stray percent sign is not an error");
});

test("map links: the link inside what the Maps app shares, Google hosts only", () => {
  assert.equal(mapLinkOf("https://maps.app.goo.gl/AKr1XE5PbZq8uYxN7")?.href, "https://maps.app.goo.gl/AKr1XE5PbZq8uYxN7");
  assert.equal(mapLinkOf("Sri Sai Tiffins, Benz Circle\nhttps://maps.app.goo.gl/AKr1XE5PbZq8uYxN7?g_st=ac")?.hostname, "maps.app.goo.gl");
  assert.equal(mapLinkOf("https://goo.gl/maps/5URZH1fAZ6S6Ew2k9")?.hostname, "goo.gl");
  assert.equal(mapLinkOf("https://maps.google.com/maps?q=Benz+Circle&ftid=0x3a35:0x93")?.hostname, "maps.google.com");
  assert.equal(mapLinkOf("https://www.google.co.in/maps/place/Benz+Circle")?.hostname, "www.google.co.in");
  assert.equal(mapLinkOf("https://goo.gl/abc123"), null, "a goo.gl link that is not a map");
  assert.equal(mapLinkOf("https://example.com/maps/@16.4995,80.6564"), null);
  assert.equal(mapLinkOf("http://maps.app.goo.gl.evil.example/x"), null);
  assert.equal(mapLinkOf("16.4995, 80.6564"), null);
});

test("areas: grouped from pinned, approved shops, best match first", () => {
  const areas = areasOf([
    { status: "APPROVED", area: "Benz Circle", city: "Vijayawada", geo: benz },
    { status: "APPROVED", area: "benz circle ", city: "Vijayawada", geo: { lat: 16.5005, lng: 80.6574 } },
    { status: "PENDING", area: "Labbipet", city: "Vijayawada", geo: benz },
    { status: "APPROVED", area: "Indiranagar", city: "Bengaluru", geo: null }
  ]);
  assert.equal(areas.length, 1);
  assert.equal(areas[0].shops, 2);
  assert.equal(matchAreas(areas, "benz")[0].label, "Benz Circle, Vijayawada");
  assert.equal(matchAreas(areas, "mysuru").length, 0);
});

const update = (patch: Record<string, unknown>, id = "u1"): Mutation => ({ id, name: "shop.update", args: { shopId: "s_sai", patch }, at: NOW });

test("owners fine-tune their pin; moving to another area needs the team", () => {
  let world = seedWorld(NOW);
  // First pin on an approved shop becomes the checked pin.
  const first = runMutation(world, update({ geo: benz }), owner, NOW);
  world = applyChanges(world, first.changes);
  assert.deepEqual(world.shops.s_sai.geoAnchor, benz);
  const small = runMutation(world, update({ geo: { lat: benz.lat + 2 / 111, lng: benz.lng } }), owner, NOW);
  world = applyChanges(world, small.changes);
  assert.equal(small.kind, "shop.pinned");
  assert.throws(() => runMutation(world, update({ geo: { lat: benz.lat + 5 / 111, lng: benz.lng } }), owner, NOW), /up to 3 km/);
  assert.throws(() => runMutation(world, update({ geo: { lat: 51.5, lng: -0.12 } }), owner, NOW), /India/);
  assert.throws(() => runMutation(world, update({ geo: null }), owner, NOW), /needs its pin/);
  assert.throws(() => runMutation(world, update({ reachKm: 20 }), owner, NOW), /1 to 15/);
  // The team moves it anywhere, and that becomes the checked pin.
  const far = { lat: 16.67968, lng: benz.lng }; // about 20 km north
  const moved = runMutation(world, update({ geo: far }), admin, NOW);
  world = applyChanges(world, moved.changes);
  assert.deepEqual(world.shops.s_sai.geoAnchor, far);
  const reach = runMutation(world, update({ reachKm: 15 }), owner, NOW);
  assert.equal(applyChanges(world, reach.changes).shops.s_sai.reachKm, 15);
});

test("the team approves a shop only once it has a pin, and that pin is the checked one", () => {
  let world = seedWorld(NOW);
  const pending = Object.values(world.shops).find((s) => s.status === "PENDING")!;
  world = applyChanges(world, [{ table: "shops", op: "patch", id: pending.id, patch: { geo: null } }]);
  const approve: Mutation = { id: "r1", name: "shop.review", args: { shopId: pending.id, decision: "APPROVED" }, at: NOW };
  assert.throws(() => runMutation(world, approve, admin, NOW), /pin first/);
  world = applyChanges(world, [{ table: "shops", op: "patch", id: pending.id, patch: { geo: benz } }]);
  const ok = runMutation(world, approve, admin, NOW);
  assert.deepEqual(applyChanges(world, ok.changes).shops[pending.id].geoAnchor, benz);
});
