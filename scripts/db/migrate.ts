/**
 * Applies server/migrations/*.sql to the v2 schema, in order, once each.
 *
 *   VM_DATABASE_URL=postgres://... npx tsx scripts/db/migrate.ts
 *
 * Each file runs in its own transaction and is recorded in vm_migrations.applied, so re-running
 * is safe. Never run against production by hand: deploys run it (see scripts/vercel-build.mjs).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const url = process.env.VM_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set VM_DATABASE_URL (or DATABASE_URL).");
  process.exit(1);
}

const dir = join(process.cwd(), "server", "migrations");
const files = readdirSync(dir)
  .filter((f) => /^\d{4}_.+\.sql$/.test(f))
  .sort();

async function main() {
  const client = new Client({ connectionString: url });
  await client.connect();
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
