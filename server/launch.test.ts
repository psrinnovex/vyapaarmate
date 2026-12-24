/**
 * Before launch, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/launch.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { NextRequest } from "next/server";
import { GET as preList } from "@/app/api/v2/admin/pre-registrations/route";
import { GET as areas } from "@/app/api/v2/areas/route";
import { POST as preRegister } from "@/app/api/v2/intake/pre-register/route";
import { GET as launch, POST as askLaunch } from "@/app/api/v2/launch/route";
import { GET as platformRoute } from "@/app/api/v2/platform/route";
import { PRE_MONTHS } from "@/features/launch";
import { proxy } from "@/proxy";
import { inviteGuest, openLaunch, planLaunch, removeGuest } from "./admin/platform";
import { consoleSettings } from "./admin/settings";
import { requestCode } from "./auth/flows";
import { createSession, type Account } from "./auth/session";
import { pool, query } from "./db";
import { deleteAccount } from "./deletion";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { HttpError, route } from "./http";
import { handlers } from "./jobs/handlers";
import { loadPlatform } from "./platform";
import { listPreRegistrations, markContacted, removePreRegistration } from "./preregister";
import type { Grant } from "./sync/visibility";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const DAY = 86_400_000;

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya", job: null };
const agent: Grant = { ...admin, job: "Support agent" };
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };
const says = (status: number, words: RegExp) => (e: unknown) => e instanceof HttpError && e.status === status && words.test(e.message);

const at = (path: string, token?: string, init: RequestInit = {}) => new Request(`http://localhost:3100${path}`, { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers as Record<string, string>) } });
const send = (path: string, value: unknown, ip = "10.0.0.1") => at(path, undefined, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(value) });
const visit = (path: string, token?: string) => proxy(new NextRequest(at(path, token)));
const shop = { kind: "shop", name: "Asha  Rao", phone: "+91 98450 11223", email: "", shopName: "Asha Tiffins", shopKind: "Tiffin centre", town: "Jayanagar, Bengaluru", pin: "560041", agree: true, from: "poster", lang: "kn" };
const customer = { kind: "customer", name: "Ravi", phone: "9845011224", email: "Ravi@Example.com", shopName: "", shopKind: "", town: "Guntur", pin: "522001", agree: true };

const session = async (id: string) => (await createSession((await query<Account>(`SELECT * FROM vm.account WHERE id = $1`, [id]))[0], `t-${id}`, "app", true)).token;

describe("Before launch", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  let sai = "";
  let ramesh = "";
  let priya = "";
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
        [sai, ramesh, priya] = [await session("a_s_sai"), await session("a_ramesh"), await session("a_admin")];
  });
  beforeEach(async () => {
    await query("DELETE FROM vm.preregistration");
    await query("DELETE FROM vm.attempt");
    await query("DELETE FROM vm.otp");
    await query("INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ('launch', '{\"open\": false, \"day\": null, \"guests\": []}', 'Test') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value");
    await loadPlatform({ fresh: true });
  });
  after(async () => {
    await pool().end();
  });

  test("closed, the API answers only its public parts, and the team", async () => {
    const shut = await areas(at("/api/v2/areas"));
    assert.equal(shut.status, 403);
    assert.equal((await shut.json()).closed, true);
    assert.equal((await areas(at("/api/v2/areas", sai))).status, 403, "a registered owner who isn't invited");
    assert.equal((await areas(at("/api/v2/areas", priya))).status, 200, "the team");
    assert.equal((await platformRoute()).status, 200);
    assert.deepEqual(await (await launch(at("/api/v2/launch"))).json(), { in: false });
    assert.deepEqual(await (await launch(at("/api/v2/launch", priya))).json(), { in: true });
  });

  test("a guest comes in by number or email, with their staff, until taken off", async () => {
    await assert.rejects(inviteGuest(agent, { who: "9000000101", name: "" }), says(403, /Admin/));
    await assert.rejects(inviteGuest(admin, { who: "12345", name: "" }), says(400, /10-digit/));
    await inviteGuest(admin, { who: "+91 90000 00101", name: "Sri Sai Tiffins" });
    assert.equal((await areas(at("/api/v2/areas", sai))).status, 200);
    assert.equal((await areas(at("/api/v2/areas", ramesh))).status, 403);
    await query("INSERT INTO vm.account (id, phone, name, role, shop_id) VALUES ('a_helper', '9812300011', 'Lakshmi', 'staff', 's_sai') ON CONFLICT (id) DO NOTHING");
    assert.equal((await areas(at("/api/v2/areas", await session("a_helper")))).status, 200, "their staff");

    // The list is the team's: visitors never see who is on it.
    assert.doesNotMatch(await (await platformRoute()).text(), /9000000101|guests/);
    assert.deepEqual((await consoleSettings(admin)).edit.launch.guests, [{ who: "9000000101", name: "Sri Sai Tiffins" }]);
    const [log] = await query<{ did: string }>("SELECT did FROM vm.audit ORDER BY id DESC LIMIT 1");
    assert.match(log.did, /Sri Sai Tiffins \(••••••0101\)/);

    await removeGuest(admin, "9000000101");
    assert.equal((await areas(at("/api/v2/areas", sai))).status, 403);

    await query("UPDATE vm.account SET email = 'ramesh@example.com' WHERE id = 'a_ramesh'");
    await inviteGuest(admin, { who: "Ramesh@Example.com", name: "" });
    assert.equal((await areas(at("/api/v2/areas", ramesh))).status, 200);
  });

  test("sign-in codes go only to people who may come in", async () => {
    const ask = (value: unknown) => route(requestCode)(send("/api/v2/auth/code", value));
    const no = await ask({ phone: "9812300000", purpose: "customer" });
    assert.equal(no.status, 403);
    assert.match((await no.json()).error, /pre-register/i);
    assert.equal((await ask({ email: "someone@example.com", purpose: "join" })).status, 403);
    assert.equal((await query("SELECT 1 FROM vm.otp")).length, 0);
    await inviteGuest(admin, { who: "9812300000", name: "Test shop" });
    assert.equal((await ask({ phone: "9812300000", purpose: "join" })).status, 200, "someone new, invited");
  });

  test("the invitation page asks who is on the list before any form opens", async () => {
    const ask = async (who: string, ip?: string) => {
      const res = await askLaunch(send("/api/v2/launch", { who }, ip));
      return [res.status, (await res.json()).in] as const;
    };
    await inviteGuest(admin, { who: "9812300000", name: "Test shop" });
    assert.deepEqual(await ask("+91 98123 00000"), [200, true], "invited, with no account yet");
    assert.deepEqual(await ask("9812300001"), [200, false]);
    assert.deepEqual(await ask("someone@example.com"), [200, false]);
    assert.deepEqual(await ask("admin@pshrinnovex.in"), [200, true], "the team");
    assert.deepEqual(await ask("12345"), [400, undefined]);
    // Someone guessing numbers is stopped, on the sign-in too.
    await query("INSERT INTO vm.attempt (key) SELECT 'invited:ip:10.9.9.9' FROM generate_series(1, 200)");
    assert.equal((await ask("9812300001", "10.9.9.9"))[0], 429);
    assert.equal((await route(requestCode)(send("/api/v2/auth/code", { phone: "9812300001", purpose: "customer" }, "10.9.9.9"))).status, 429);
    await openLaunch(admin, true);
    assert.deepEqual(await ask("9812300001"), [200, true], "everyone after launch");
  });

  test("the product's pages and the earlier API lead to pre-registration", async () => {
    const to = async (path: string, token?: string) => (await visit(path, token))?.headers.get("location")?.replace("http://localhost:3100", "") ?? null;
    assert.equal(await to("/shops"), "/pre-register?for=customer");
    assert.equal(await to("/s/sri-sai-tiffins"), "/pre-register?for=customer");
    assert.equal(await to("/console/orders"), "/pre-register?for=shop");
    assert.equal(await to("/join"), "/pre-register?for=shop");
    assert.equal(await to("/signup"), "/pre-register?for=customer", "no account without an invitation");
    for (const door of ["/join?invited=1", "/signin", "/console/sign-in"]) assert.equal(await to(door), null, door);
    assert.equal(await to("/shops", priya), null);
    assert.equal((await visit("/api/businesses")).status, 403);
    assert.notEqual((await visit("/api/health")).status, 403);
    await openLaunch(admin, true);
    assert.equal(await to("/shops"), null);
    assert.equal((await areas(at("/api/v2/areas"))).status, 200);
  });

  test("the launch day is shown to visitors, and only an Admin opens the doors", async () => {
    await assert.rejects(openLaunch(agent, true), says(403, /Admin/));
    await assert.rejects(planLaunch(admin, Date.now() - DAY), says(400, /still to come/));
    await planLaunch(admin, Date.now() + 30 * DAY);
    const { launch: facts } = await (await platformRoute()).json();
    assert.equal(facts.open, false);
    assert.ok(facts.day > Date.now());
  });

  test("a shop and a customer pre-register; the same number again corrects it", async () => {
    const first = await preRegister(send("/api/v2/intake/pre-register", shop));
    assert.equal(first.status, 200);
    const { ref } = await first.json();
    assert.match(ref, /^PR-[2-9A-Z]{6}$/);
    assert.equal((await preRegister(send("/api/v2/intake/pre-register", customer))).status, 200);
    const again = await preRegister(send("/api/v2/intake/pre-register", { ...shop, shopName: "Asha Tiffin Room", from: "poster" }));
    assert.equal((await again.json()).ref, ref);
    const { rows, total, totals } = await listPreRegistrations(admin, {});
    assert.equal(total, 2);
    assert.deepEqual(totals, { shops: 1, customers: 1, today: 2, todo: 2, poster: 1 });
    const saved = rows.find((r) => r.kind === "shop");
    assert.deepEqual([saved?.name, saved?.phone, saved?.shopName, saved?.source, saved?.lang], ["Asha Rao", "9845011223", "Asha Tiffin Room", "poster", "kn"]);
    assert.equal(rows.find((r) => r.kind === "customer")?.email, "ravi@example.com");
  });

  test("the form refuses what is missing, and floods", async () => {
    const problem = async (value: object) => {
      const res = await preRegister(send("/api/v2/intake/pre-register", value, `10.1.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`));
      return [res.status, (await res.json()).error] as const;
    };
    assert.match((await problem({ ...shop, phone: "12345" }))[1], /10-digit/);
    assert.match((await problem({ ...shop, shopName: "" }))[1], /business name/);
    assert.match((await problem({ ...shop, pin: "5600" }))[1], /6-digit PIN/);
    assert.equal((await problem({ ...shop, agree: false }))[0], 400);
    assert.equal((await problem({ ...shop, website: "http://spam.example" }))[0], 200, "a robot is told nothing");
    assert.equal((await listPreRegistrations(admin, {})).total, 0);
    for (let i = 0; i < 5; i++) assert.equal((await problem(shop))[0], 200);
    assert.equal((await problem(shop))[0], 429);
  });

  test("the team searches, marks, erases and downloads the list", async () => {
    await preRegister(send("/api/v2/intake/pre-register", { ...shop, name: '=HYPERLINK("x")' }));
    await preRegister(send("/api/v2/intake/pre-register", customer));
    await assert.rejects(listPreRegistrations(owner, {}), says(403, /team/));
    const [row] = (await listPreRegistrations(admin, { find: "011223" })).rows;
    assert.equal(row.phone, "9845011223");
    assert.equal((await listPreRegistrations(admin, { kind: "customer", find: "guntur" })).total, 1);
    assert.equal((await listPreRegistrations(admin, { find: "100%" })).total, 0);
    await markContacted(agent, row.id, true);
    assert.deepEqual((await listPreRegistrations(admin, { todo: true })).rows.map((r) => r.kind), ["customer"]);

    assert.equal((await preList(at("/api/v2/admin/pre-registrations?format=csv", sai))).status, 403);
    const csv = await (await preList(at("/api/v2/admin/pre-registrations?format=csv&kind=shop", priya))).text();
    assert.match(csv, /"'=HYPERLINK\(""x""\)"/, "a name can't run as a formula");
    assert.equal(csv.trim().split("\r\n").length, 2);
    const [log] = await query<{ kind: string; did: string }>("SELECT kind, did FROM vm.audit ORDER BY id DESC LIMIT 1");
    assert.deepEqual(log, { kind: "export", did: "Downloaded 1 pre-registration" });

    await assert.rejects(removePreRegistration(agent, row.id), says(403, /Admin/));
    await removePreRegistration(admin, row.id);
    assert.equal((await listPreRegistrations(admin, {})).total, 1);
  });

  test("a pre-registration goes after the promised months, and with the person's account", async () => {
    await preRegister(send("/api/v2/intake/pre-register", shop));
    await preRegister(send("/api/v2/intake/pre-register", { ...customer, phone: "9000001001" }));
    await query("UPDATE vm.preregistration SET created_at = now() - make_interval(months => $1, days => 1) WHERE kind = 'shop'", [PRE_MONTHS]);
    await handlers.retention({ id: "1", kind: "retention", payload: {}, attempts: 1 } as never);
    assert.deepEqual((await listPreRegistrations(admin, {})).rows.map((r) => r.kind), ["customer"]);
    await deleteAccount("a_ramesh");
    assert.equal((await listPreRegistrations(admin, {})).total, 0);
  });
});
