import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);
const SECRET_PLACEHOLDERS = ["replace", "placeholder", "changeme", "change-me", "example", "your-secret", "todo"];

function fail(message) {
  throw new Error(`[production-build] ${message}`);
}

function databaseUrl(name) {
  const value = process.env[name]?.trim();
  if (!value) fail(`${name} is required for a production deployment.`);

  let url;
  try {
    url = new URL(value);
  } catch {
    fail(`${name} must be a valid PostgreSQL URL.`);
  }

  if (!url || !["postgres:", "postgresql:"].includes(url.protocol)) {
    fail(`${name} must use the PostgreSQL protocol.`);
  }
  if (LOCAL_HOSTS.has(url.hostname)) {
    fail(`${name} must not target a local database in production.`);
  }
  if (url.searchParams.get("sslmode") !== "require") {
    fail(`${name} must include sslmode=require.`);
  }

  return url;
}

function supabaseProjectRef(url) {
  const username = decodeURIComponent(url.username);
  const poolerUsername = /^postgres\.([a-z0-9-]+)$/i.exec(username);
  if (poolerUsername) return poolerUsername[1].toLowerCase();

  const directHost = /^db\.([a-z0-9-]+)\.supabase\.co$/i.exec(url.hostname);
  return directHost?.[1]?.toLowerCase() ?? null;
}

function validateCronSecret() {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (secret.length < 32) fail("CRON_SECRET must be set and at least 32 characters in Production.");

  const normalized = secret.toLowerCase();
  if (SECRET_PLACEHOLDERS.some((placeholder) => normalized.includes(placeholder))) {
    fail("CRON_SECRET must not contain a placeholder value in Production.");
  }
}

function validateProductionDatabaseTarget() {
  const runtimeUrl = databaseUrl("DATABASE_URL");
  const directUrl = databaseUrl("DIRECT_URL");

  if (!runtimeUrl.hostname.endsWith(".pooler.supabase.com")) {
    fail("DATABASE_URL must use the Supabase transaction pooler.");
  }
  if (runtimeUrl.port !== "6543" || runtimeUrl.searchParams.get("pgbouncer") !== "true") {
    fail("DATABASE_URL must use port 6543 with pgbouncer=true.");
  }

  const directPooler = directUrl.hostname.endsWith(".pooler.supabase.com");
  const directDatabase = /^db\.[a-z0-9-]+\.supabase\.co$/i.test(directUrl.hostname);
  if (!directPooler && !directDatabase) {
    fail("DIRECT_URL must use a Supabase session pooler or direct database host.");
  }
  if (directPooler && directUrl.port !== "5432") {
    fail("A Supabase session-pooler DIRECT_URL must use port 5432.");
  }
  if (directDatabase && directUrl.port && directUrl.port !== "5432") {
    fail("A direct Supabase DIRECT_URL must use port 5432.");
  }
  if (directUrl.searchParams.get("pgbouncer") === "true") {
    fail("DIRECT_URL must not enable pgbouncer.");
  }

  const runtimeProject = supabaseProjectRef(runtimeUrl);
  const directProject = supabaseProjectRef(directUrl);
  if (!runtimeProject || !directProject || runtimeProject !== directProject) {
    fail("DATABASE_URL and DIRECT_URL must resolve to the same Supabase project.");
  }
  if (runtimeUrl.pathname !== directUrl.pathname) {
    fail("DATABASE_URL and DIRECT_URL must resolve to the same database.");
  }
}

function runNodeCli(relativePath, args, label) {
  const result = spawnSync(process.execPath, [resolve(relativePath), ...args], {
    env: process.env,
    stdio: "inherit"
  });

  if (result.error) fail(`${label} could not start: ${result.error.message}`);
  if (result.status !== 0) fail(`${label} failed with exit code ${result.status ?? "unknown"}.`);
}

/**
 * The v2 database updates (server/migrations, schema vm), once each, in order, as
 * `scripts/db/migrate.ts` applies them by hand. Only when the owner turns it on with
 * VM_MIGRATE_ON_DEPLOY=1 in Vercel's Production settings; otherwise they stay a manual step.
 * Uses the direct (session) connection: the update takes a lock the transaction pooler can't hold.
 */
/** Supabase's transaction pooler (port 6543, or pgbouncer=true) drops session locks between statements */
function transactionPooler(url) {
  try {
    const u = new URL(url);
    return u.port === "6543" || u.searchParams.get("pgbouncer") === "true";
  } catch {
    return false;
  }
}

function applyV2Updates() {
  if (process.env.VM_MIGRATE_ON_DEPLOY?.trim() !== "1") {
    console.log("[production-build] v2 database updates not applied here (VM_MIGRATE_ON_DEPLOY is not 1).");
    return;
  }
  // The same database the v2 server uses (server/db.ts): DIRECT_URL only when v2 shares the main DATABASE_URL.
  const own = process.env.VM_DATABASE_URL?.trim();
  const direct = process.env.VM_DATABASE_DIRECT_URL?.trim() || (own ? own : process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim());
  if (!direct) fail("VM_MIGRATE_ON_DEPLOY is on, but there is no VM_DATABASE_DIRECT_URL, VM_DATABASE_URL or DIRECT_URL to apply the v2 updates with.");
  if (transactionPooler(direct)) fail("VM_MIGRATE_ON_DEPLOY is on, but the v2 database URL is a transaction pooler (port 6543), which can't hold the update lock. Set VM_DATABASE_DIRECT_URL to the direct or session connection (port 5432).");
  console.log("[production-build] Applying v2 database updates (server/migrations).");
  const result = spawnSync(process.execPath, ["--import", "tsx", resolve("scripts/db/migrate.ts")], {
    env: { ...process.env, VM_DATABASE_URL: direct },
    stdio: "inherit"
  });
  if (result.error) fail(`v2 database updates could not start: ${result.error.message}`);
  if (result.status !== 0) fail(`v2 database updates failed with exit code ${result.status ?? "unknown"}.`);
}

const vercelEnvironment = process.env.VERCEL_TARGET_ENV?.trim() || process.env.VERCEL_ENV?.trim() || "";
const isVercelBuild = process.env.VERCEL === "1" || Boolean(vercelEnvironment);
if (isVercelBuild && !["production", "preview", "development"].includes(vercelEnvironment)) {
  fail("Vercel must expose VERCEL_ENV or VERCEL_TARGET_ENV before building.");
}

/**
 * The demo site (NEXT_PUBLIC_VM_SITE=demo, lib/demo-site.ts) runs on sample data in the browser.
 * It must never hold a way into real data, so it refuses to build next to any of these.
 */
const REAL_DATA_SETTINGS = [
  "DATABASE_URL",
  "DIRECT_URL",
  "VM_DATABASE_URL",
  "VM_DATABASE_DIRECT_URL",
  "VM_AUTH_SECRET",
  "VM_SECRETS_KEY",
  "VM_S3_ACCESS_KEY",
  "VM_S3_SECRET_KEY",
  "RESEND_API_KEY",
  "WHATSAPP_ACCESS_TOKEN",
  "CASHFREE_SECRET_KEY",
  "AI_GATEWAY_API_KEY"
];

function validateDemoSite() {
  const present = REAL_DATA_SETTINGS.filter((name) => process.env[name]?.trim());
  if (present.length) fail(`The demo site must not hold real-data settings; remove ${present.join(", ")} from its Vercel project.`);
  if (process.env.NEXT_PUBLIC_SYNC_MODE === "remote") fail("The demo site runs on sample data; remove NEXT_PUBLIC_SYNC_MODE from its Vercel project.");
}

const demoSite = process.env.NEXT_PUBLIC_VM_SITE?.trim() === "demo";
const isVercelProduction = vercelEnvironment === "production" && !demoSite;
let migrationGate = "not-applicable";
let cronSecretGate = "not-applicable";

if (demoSite) {
  validateDemoSite();
  console.log("[production-build] Demo site: sample data only, no database or keys.");
}

if (isVercelProduction) {
  validateCronSecret();
  cronSecretGate = "passed";
  validateProductionDatabaseTarget();
  console.log("[production-build] Database target verified; applying committed Prisma migrations.");
  runNodeCli("node_modules/prisma/build/index.js", ["migrate", "deploy"], "Prisma migration deployment");
  migrationGate = "passed";
  applyV2Updates();
}

process.env.NEXT_PUBLIC_PRODUCTION_MIGRATION_GATE = migrationGate;
process.env.NEXT_PUBLIC_PRODUCTION_CRON_GATE = cronSecretGate;
process.env.NEXT_PUBLIC_RELEASE_COMMIT = process.env.VERCEL_GIT_COMMIT_SHA?.trim() || "local";

runNodeCli("node_modules/next/dist/bin/next", ["build"], "Next.js production build");
