/**
 * Open areas and the coming-soon ones, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/areas.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { GET as areasRoute } from "@/app/api/v2/areas/route";
import { GET as platformRoute } from "@/app/api/v2/platform/route";
import { areaWords, type OpenArea } from "@/features/areas";
import { distanceKm } from "@/features/geo";
import { roundShape } from "@/features/shape";
import { closeArea, openArea, openEverywhere } from "./admin/areas";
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

const BENZ: OpenArea = { id: "", name: " Benz  Circle ", city: "Vijayawada", also: null, lat: 16.4995, lng: 80.6564, km: 0, shape: roundShape({ lat: 16.4995, lng: 80.6564, km: 2 }, 12), near: 0.5, pins: ["520010"] };
const HSR_AREA: OpenArea = { id: "", name: "HSR Layout", city: "Bengaluru", also: null, lat: 12.9116, lng: 77.6474, km: 0, shape: roundShape({ lat: 12.9116, lng: 77.6474, km: 2 }, 12), near: 0.5, pins: ["560102"] };
const BENZ_CIRCLE = { lat: 16.4995, lng: 80.6564 };
const HSR = { lat: 12.9116, lng: 77.6474 };
/** 2.3 km from the middle of HSR Layout, in the streets just around it. */
const BESIDE_HSR = { lat: 12.9323, lng: 77.6474 };
/** About 7 km from HSR Layout: inside the reach of its shops, outside the area. */
const JAYANAGAR = { lat: 12.9308, lng: 77.5838 };

let n = 0;
const change = (name: string, args: unknown) => ({ id: `t${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}aa`, name, args, at: Date.now() });
const listed = async (near: { lat: number; lng: number }) => Object.keys((await snapshot(visitor, { directory: true, near })).world.shops).sort();
const register = async (phone: string, geo: { lat: number; lng: number }) => {
  const owner: Grant = { accountId: `a_${phone}`, role: "customer", shopId: null, phone, device: `join-${phone}` };
  await query("INSERT INTO vm.account (id, phone, name, role) VALUES ($1, $2, 'New Owner', 'customer') ON CONFLICT DO NOTHING", [owner.accountId, phone]);
  const [result] = await push(owner, [change("shop.register", { name: `Shop ${phone}`, local: "", script: "te", kind: "salon", area: "Main Road", city: "Town", state: "Karnataka", phone, owner: "New Owner", legalName: "New Owner", address: "1 Main Road, Town", gstin: "", fssai: "", upi: `${phone}@okaxis`, plan: "FREE", geo, reachKm: 10 })]);
  return result;
};

describe("Open areas", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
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
  const audited = async () => (await query<{ did: string }>("SELECT did FROM vm.audit ORDER BY id DESC LIMIT 1"))[0].did;

  test("with nothing saved, only Bengaluru's shops are found nearby", async () => {
    assert.equal(areaWords((await (await platformRoute()).json()).served), "Bengaluru");
    assert.ok((await listed(HSR)).includes("s_anna"));
    assert.deepEqual(await listed(BENZ_CIRCLE), []);
    const labels = async () => (await (await areasRoute(new Request("http://localhost:3100/api/v2/areas"))).json()).areas.map((a: { label: string }) => a.label).join("; ");
    assert.doesNotMatch(await labels(), /Vijayawada|Guntur|Visakhapatnam/);
    // A shop's own link opens from anywhere.
    assert.ok((await snapshot(visitor, { slugs: ["sri-sai-tiffins"] })).world.shops.s_sai);
  });

  test("areas are added while all of a city is open, and closing the city leaves only them", async () => {
    await openArea(admin, HSR_AREA);
    assert.ok((await listed(JAYANAGAR)).includes("s_anna"), "nothing changes for anyone yet");
    const { cities } = (await consoleSettings(admin)).edit;
    assert.ok(cities.shops.inside.bengaluru >= cities.shops.inside["hsr-layout-bengaluru"]);
    assert.equal(cities.shops.only["hsr-layout-bengaluru"], 0, "all of Bengaluru still covers its shops");

    await closeArea(admin, "bengaluru");
    assert.equal(await audited(), "Closed all of Bengaluru");
    assert.equal(areaWords((await (await platformRoute()).json()).served), "HSR Layout, Bengaluru");
    assert.ok((await listed(HSR)).includes("s_anna"));
    // Strictly area by area: a shop of an open area could reach them, and they still see that we will be there soon.
    assert.deepEqual(await listed(JAYANAGAR), []);
    assert.ok((await snapshot(visitor, { slugs: ["sri-sai-tiffins"] })).world.shops.s_sai, "a shop's own link opens from anywhere");
    assert.match((await register("9812000004", JAYANAGAR)).error ?? "", /takes shops in HSR Layout, Bengaluru for now/);
    assert.equal((await register("9812000005", HSR)).ok, true);

    // The streets just around the area are in, until the team takes them out.
    assert.ok((await listed(BESIDE_HSR)).includes("s_anna"));
    assert.equal((await register("9812000006", BESIDE_HSR)).ok, true);
    await openArea(admin, { ...HSR_AREA, id: "hsr-layout-bengaluru", near: 0 });
    assert.match((await register("9812000007", BESIDE_HSR)).error ?? "", /takes shops in HSR Layout/);
  });

  test("a shop joins, and is approved, only inside an open area", async () => {
    const outside = await register("9812000001", BENZ_CIRCLE);
    assert.equal(outside.ok, false);
    assert.match(outside.error ?? "", /takes shops in Bengaluru for now.*pre-register/);
    assert.equal((await register("9812000002", HSR)).ok, true);

    // One that asked to join while its area was open, and is still waiting when it closes.
    await openArea(admin, BENZ);
    const waiting = await register("9812000003", BENZ_CIRCLE);
    assert.equal(waiting.ok, true, waiting.error);
    await closeArea(admin, "benz-circle-vijayawada");
    const approve = () => push(admin, [change("shop.review", { shopId: waiting.shopId, decision: "APPROVED" })]);
    assert.match((await approve())[0].error ?? "", /outside the open areas.*Settings, Areas/);
    assert.equal((await push(admin, [change("shop.review", { shopId: waiting.shopId, decision: "REJECTED", note: "Wrong UPI ID" })]))[0].ok, true, "it can still be sent back");
    await openArea(admin, BENZ);
    assert.equal((await approve())[0].ok, true);
  });

  test("an area the team opens takes effect at once, and closes again", async () => {
    await assert.rejects(openArea(agent, BENZ), says(403, /Admin/));
    await openArea(admin, BENZ);
    assert.ok((await listed(BENZ_CIRCLE)).includes("s_sai"));
    const { cities } = (await consoleSettings(admin)).edit;
    assert.deepEqual(cities.cities.map((c) => [c.id, c.name, c.city ?? null]), [["bengaluru", "Bengaluru", null], ["benz-circle-vijayawada", "Benz Circle", "Vijayawada"]]);
    assert.ok(cities.shops.inside["benz-circle-vijayawada"] >= 1);
    assert.equal(cities.shops.only["benz-circle-vijayawada"], cities.shops.inside["benz-circle-vijayawada"]);
    assert.ok(cities.shops.outside.some((s) => /Guntur/.test(s.city)));
    assert.equal(await audited(), "Opened Benz Circle, Vijayawada: 12 sq km and 500 m around it, PIN codes 520010");

    await assert.rejects(openArea(admin, BENZ), says(400, /already open/));
    await assert.rejects(openArea(admin, { ...BENZ, name: "Mysuru", city: null }), says(400, /city or town/));
    await assert.rejects(openArea(admin, { ...BENZ, name: "Labbipet", shape: undefined }), says(400, /edge on the map/));
    await openArea(admin, { ...BENZ, id: "benz-circle-vijayawada", shape: roundShape({ ...BENZ_CIRCLE, km: 4 }), near: 1 });
    const kept = (await consoleSettings(admin)).edit.cities.cities[1];
    assert.equal(kept.shape?.length, 24);
    assert.ok(kept.km >= 5 && kept.km < 5.2, "the circle that apps from before shapes read holds the area and what is around it");
    assert.ok(distanceKm(kept, BENZ_CIRCLE) < 0.05);
    await closeArea(admin, "benz-circle-vijayawada");
    assert.deepEqual(await listed(BENZ_CIRCLE), []);
    await assert.rejects(closeArea(admin, "bengaluru"), says(400, /one area/));
    await assert.rejects(closeArea(admin, "benz-circle-vijayawada"), says(404, /no longer/));

    await openEverywhere(admin, true);
    assert.ok((await listed(BENZ_CIRCLE)).includes("s_sai"));
    await openEverywhere(admin, false);
    assert.deepEqual(await listed(BENZ_CIRCLE), []);
  });

  test("the waiting list says where people wait outside the open areas, by PIN code", async () => {
    const add = (phone: string, kind: "shop" | "customer", town: string, pin: string) =>
      preRegister({ kind, name: "Someone", phone, email: "", shopName: kind === "shop" ? "A shop" : "", shopKind: kind === "shop" ? "Clinic" : "", town, pin, lang: "en", source: "area" }, "10.0.0.9");
    await add("9812000011", "customer", "Benz Circle, Vijayawada", "520010");
    await add("9812000012", "shop", "benz circle, vijayawada", "520010");
    await add("9812000016", "customer", "Benz Circle , Vijayawada", "520010");
    await add("9812000013", "customer", "Tadepalli", "522501");
    await add("9812000014", "shop", "Jayanagar, Bengaluru", "560041");
    await add("9812000015", "customer", "HSR Layout, Bengaluru", "560102");
    const all = await listPreRegistrations(admin, {});
    assert.deepEqual(all.areas, [{ pin: "520010", area: "Benz Circle", city: "Vijayawada", shops: 1, customers: 2 }, { pin: "522501", area: "Tadepalli", city: "", shops: 0, customers: 1 }]);
    assert.deepEqual(all.rows.filter((r) => !r.soon).map((r) => r.pin).sort(), ["560041", "560102"]);
    assert.equal((await listPreRegistrations(admin, { area: "520010" })).total, 3);

    await openArea(admin, HSR_AREA);
    await openArea(admin, BENZ);
    await closeArea(admin, "bengaluru");
    assert.deepEqual((await listPreRegistrations(admin, {})).areas.map((a) => a.area), ["Jayanagar", "Tadepalli"]);
  });
});
