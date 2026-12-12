/**
 * Applies server/migrations/*.sql to the v2 schema, in order, once each.
 *
 *   VM_DATABASE_URL=postgres://... npx tsx scripts/db/migrate.ts
 *
 * Each file runs in its own transaction and is recorded in vm_migrations.applied, so re-running
 * is safe; a file that fails is rolled back and the ones after it wait. With --check it only lists
 * what is applied and what is waiting, and changes nothing. The deploy does not run these (the
 * Vercel build applies only the older app's Prisma migrations): the owner runs them once per
 * update, for example with _update/Apply database updates.cmd on the laptop.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { pgConfig } from "../../server/db-url";

const url = process.env.VM_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set VM_DATABASE_URL (or DATABASE_URL).");
  process.exit(1);
}

const dir = join(process.cwd(), "server", "migrations");
const files = readdirSync(dir)
  .filter((f) => /^\d{4}_.+\.sql$/.test(f))
  .sort();

const check = process.argv.includes("--check");

async function main() {
  const client = new Client(pgConfig(url!));
  await client.connect();
  const where = (() => {
    try {
      const u = new URL(url!);
      return `${u.hostname}${u.port ? `:${u.port}` : ""}${u.pathname}`;
    } catch {
      return "the database";
    }
  })();
  console.log(`connected to ${where}`);
  await client.query("CREATE SCHEMA IF NOT EXISTS vm_migrations");
  await client.query(
    "CREATE TABLE IF NOT EXISTS vm_migrations.applied (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  // One deploy at a time.
  await client.query("SELECT pg_advisory_lock(424242)");
  try {
    const done = new Set(
      (await client.query("SELECT name FROM vm_migrations.applied")).rows.map(
        (r) => r.name as string,
      ),
    );
    const waiting = files.filter((f) => !done.has(f));
    console.log(`already applied: ${files.filter((f) => done.has(f)).join(", ") || "none"}`);
    console.log(`waiting: ${waiting.join(", ") || "none"}`);
    if (check || !waiting.length) {
      if (!waiting.length) console.log("nothing to apply");
      return;
    }
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = readFileSync(join(dir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO vm_migrations.applied (name) VALUES ($1)",
          [file],
        );
        await client.query("COMMIT");
        console.log("applied", file);
      } catch (error) {
        await client.query("ROLLBACK");
        console.error(
          "failed",
          file,
          error instanceof Error ? error.message : error,
        );
        process.exitCode = 1;
        break;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(424242)");
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
