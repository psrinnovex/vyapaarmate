/**
 * Open cities and the coming-soon areas, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/cities.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { GET as areasRoute } from "@/app/api/v2/areas/route";
import { GET as platformRoute } from "@/app/api/v2/platform/route";
import { cityWords, type City } from "@/features/cities";
import { closeCity, openCity, openEverywhere } from "./admin/cities";
import { consoleSettings } from "./admin/settings";
import { pool, query } from "./db";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { HttpError } from "./http";
import { loadPlatform } from "./platform";
import { listPreRegistrations, preRegister } from "./preregister";
import { push, snapshot } from "./sync/service";
import type { Grant } from "./sync/visibility";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya", job: null };
const agent: Grant = { ...admin, job: "Support agent" };
const visitor: Grant = { accountId: null, role: "customer", shopId: null, phone: null, device: "visitor-1" };
const says = (status: number, words: RegExp) => (e: unknown) => e instanceof HttpError && e.status === status && words.test(e.message);

const VIJAYAWADA: City = { id: "", name: " Vijayawada ", also: "Bezawada", lat: 16.5062, lng: 80.648, km: 20, pins: ["520", "521"] };
const BENZ_CIRCLE = { lat: 16.4995, lng: 80.6564 };
const HSR = { lat: 12.9116, lng: 77.6474 };

let n = 0;
const change = (name: string, args: unknown) => ({ id: `t${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}aa`, name, args, at: Date.now() });
const listed = async (near: { lat: number; lng: number }) => Object.keys((await snapshot(visitor, { directory: true, near })).world.shops).sort();
const register = async (phone: string, geo: { lat: number; lng: number }) => {
  const owner: Grant = { accountId: `a_${phone}`, role: "customer", shopId: null, phone, device: `join-${phone}` };
  await query("INSERT INTO vm.account (id, phone, name, role) VALUES ($1, $2, 'New Owner', 'customer') ON CONFLICT DO NOTHING", [owner.accountId, phone]);
  const [result] = await push(owner, [change("shop.register", { name: `Shop ${phone}`, local: "", script: "te", kind: "salon", area: "Main Road", city: "Town", state: "Karnataka", phone, owner: "New Owner", legalName: "New Owner", address: "1 Main Road, Town", gstin: "", fssai: "", upi: `${phone}@okaxis`, plan: "FREE", geo, reachKm: 10 })]);
  return result;
};

describe("Open cities", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  beforeEach(async () => {
    await query("DELETE FROM vm.platform_setting WHERE key = 'cities'");
    await query("DELETE FROM vm.preregistration");
    await query("DELETE FROM vm.attempt");
    await loadPlatform({ fresh: true });
  });
  after(async () => {
    await pool().end();
  });

  test("with nothing saved, only Bengaluru's shops are found nearby", async () => {
    assert.equal(cityWords((await (await platformRoute()).json()).served), "Bengaluru");
    assert.ok((await listed(HSR)).includes("s_anna"));
    assert.deepEqual(await listed(BENZ_CIRCLE), []);
    const labels = async () => (await (await areasRoute(new Request("http://localhost:3100/api/v2/areas"))).json()).areas.map((a: { label: string }) => a.label).join("; ");
    assert.doesNotMatch(await labels(), /Vijayawada|Guntur|Visakhapatnam/);
    // A shop's own link opens from anywhere.
    assert.ok((await snapshot(visitor, { slugs: ["sri-sai-tiffins"] })).world.shops.s_sai);
  });

  test("a shop joins, and is approved, only inside an open city", async () => {
    const outside = await register("9812000001", BENZ_CIRCLE);
    assert.equal(outside.ok, false);
    assert.match(outside.error ?? "", /takes shops in Bengaluru for now.*pre-register/);
    assert.equal((await register("9812000002", HSR)).ok, true);

    // One that asked to join while its city was open, and is still waiting when it closes.
    await openCity(admin, VIJAYAWADA);
    const waiting = await register("9812000003", BENZ_CIRCLE);
    assert.equal(waiting.ok, true, waiting.error);
    await closeCity(admin, "vijayawada");
    const approve = () => push(admin, [change("shop.review", { shopId: waiting.shopId, decision: "APPROVED" })]);
    assert.match((await approve())[0].error ?? "", /outside the open cities.*Settings, Cities/);
    assert.equal((await push(admin, [change("shop.review", { shopId: waiting.shopId, decision: "REJECTED", note: "Wrong UPI ID" })]))[0].ok, true, "it can still be sent back");
    await openCity(admin, VIJAYAWADA);
    assert.equal((await approve())[0].ok, true);
  });

  test("a city the team opens takes effect at once, and closes again", async () => {
    await assert.rejects(openCity(agent, VIJAYAWADA), says(403, /Admin/));
    await openCity(admin, VIJAYAWADA);
    assert.ok((await listed(BENZ_CIRCLE)).includes("s_sai"));
    const { cities } = (await consoleSettings(admin)).edit;
    assert.deepEqual(cities.cities.map((c) => [c.id, c.name]), [["bengaluru", "Bengaluru"], ["vijayawada", "Vijayawada"]]);
    assert.ok(cities.shops.inside.vijayawada >= 1);
    assert.ok(cities.shops.outside.some((s) => /Guntur/.test(s.city)));
    const [log] = await query<{ did: string }>("SELECT did FROM vm.audit ORDER BY id DESC LIMIT 1");
    assert.equal(log.did, "Opened Vijayawada: 20 km around its centre, PIN codes from 520, 521");

    await assert.rejects(openCity(admin, VIJAYAWADA), says(400, /already open/));
    await openCity(admin, { ...VIJAYAWADA, id: "vijayawada", km: 30 });
    assert.equal((await consoleSettings(admin)).edit.cities.cities[1].km, 30);
    await closeCity(admin, "vijayawada");
    assert.deepEqual(await listed(BENZ_CIRCLE), []);
    await assert.rejects(closeCity(admin, "bengaluru"), says(400, /one city/));
    await assert.rejects(closeCity(admin, "vijayawada"), says(404, /no longer/));

    await openEverywhere(admin, true);
    assert.ok((await listed(BENZ_CIRCLE)).includes("s_sai"));
    await openEverywhere(admin, false);
    assert.deepEqual(await listed(BENZ_CIRCLE), []);
  });

  test("the waiting list says where people wait outside the open cities", async () => {
    const add = (phone: string, kind: "shop" | "customer", town: string, pin: string) =>
      preRegister({ kind, name: "Someone", phone, email: "", shopName: kind === "shop" ? "A shop" : "", shopKind: kind === "shop" ? "Clinic" : "", town, pin, lang: "en", source: "area" }, "10.0.0.9");
    await add("9812000011", "customer", "Benz Circle, Vijayawada", "520010");
    await add("9812000012", "shop", "One Town, vijayawada", "520001");
    await add("9812000013", "customer", "Tadepalli", "520501");
    await add("9812000014", "shop", "Jayanagar, Bengaluru", "560041");
    await add("9812000015", "customer", "Guntur", "522001");
    const all = await listPreRegistrations(admin, {});
    assert.deepEqual(all.areas, [{ pin: "520", town: "Vijayawada", shops: 1, customers: 2 }, { pin: "522", town: "Guntur", shops: 0, customers: 1 }]);
    assert.deepEqual(all.rows.filter((r) => !r.soon).map((r) => r.pin), ["560041"]);
    assert.equal((await listPreRegistrations(admin, { area: "520" })).total, 3);
    await openCity(admin, VIJAYAWADA);
    assert.deepEqual((await listPreRegistrations(admin, {})).areas.map((a) => a.town), ["Guntur"]);
  });
});
