/**
 * The v2 tables stay closed to everyone but VyapaarMate's own server. Needs a local Postgres with
 * the updates applied:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/migrations.test.ts
 */
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { isLocalDatabase } from "./dev/seed";
import { pool, query } from "./db";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

describe("the v2 database", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("every table has row level security on, so API roles read nothing", async () => {
    const open = await query<{ name: string }>(
      `SELECT n.nspname || '.' || c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('vm', 'vm_migrations') AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity ORDER BY 1`
    );
    assert.deepEqual(open.map((t) => t.name), [], "a new table needs ALTER TABLE ... ENABLE ROW LEVEL SECURITY in its migration");
  });

  test("the database reads and shows times in India's time", async () => {
    const [row] = await query<{ zone: string; offset: string }>("SELECT current_setting('TimeZone') AS zone, to_char(now(), 'TZH:TZM') AS offset");
    assert.deepEqual([row.zone, row.offset], ["Asia/Kolkata", "+05:30"]);
  });

  test("Supabase's API roles, where they exist, can't use the schema", async () => {
    const roles = await query<{ rolname: string; usage: boolean }>(
      "SELECT rolname, has_schema_privilege(rolname, 'vm', 'USAGE') AS usage FROM pg_roles WHERE rolname IN ('anon', 'authenticated')"
    );
    for (const role of roles) assert.equal(role.usage, false, `${role.rolname} can use vm`);
  });
});
