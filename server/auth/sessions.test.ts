/**
 * Device list and signing out other devices, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/auth/sessions.test.ts
 */
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { isLocalDatabase } from "../dev/seed";
import { pool, query } from "../db";
import { endOtherSession, listSessions } from "./flows";
import { createSession, type Account } from "./session";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const ask = (token: string, method = "GET", query = "") =>
  new Request(`http://localhost/api/v2/auth/sessions${query}`, { method, headers: { authorization: `Bearer ${token}` } });

describe("devices", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("an account sees its own devices and can sign the others out", async () => {
    await query("INSERT INTO vm.account (id, phone, name, role) VALUES ('a_dev_test', '9876500077', 'Devi', 'customer') ON CONFLICT DO NOTHING");
    await query("DELETE FROM vm.session WHERE account_id = 'a_dev_test'");
    const [account] = await query<Account>("SELECT * FROM vm.account WHERE id = 'a_dev_test'");
    const phone = await createSession(account, "phone-1", "app", false);
    const laptop = await createSession(account, "laptop-1", "web", false);
    const tablet = await createSession(account, "tablet-1", "app", false);

    const listed = (await (await listSessions(ask(phone.token))).json()) as { sessions: { id: string; kind: string; current: boolean }[] };
    assert.equal(listed.sessions.length, 3);
    assert.equal(listed.sessions.filter((s) => s.current).length, 1);
    assert.ok(listed.sessions.every((s) => /^[0-9a-f]{16}$/.test(s.id)), "only short handles, never tokens");

    const other = listed.sessions.find((s) => !s.current)!;
    const one = await endOtherSession(ask(phone.token, "DELETE", `?id=${other.id}`));
    assert.equal(one.status, 200);
    const self = listed.sessions.find((s) => s.current)!;
    await assert.rejects(endOtherSession(ask(phone.token, "DELETE", `?id=${self.id}`)), /use Sign out/);

    const rest = (await (await endOtherSession(ask(phone.token, "DELETE", "?id=others"))).json()) as { signedOut: number };
    assert.equal(rest.signedOut, 1);
    const left = (await (await listSessions(ask(phone.token))).json()) as { sessions: unknown[] };
    assert.equal(left.sessions.length, 1);
    void laptop;
    void tablet;
  });
});
