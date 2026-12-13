import { test } from "node:test";
import assert from "node:assert/strict";
import { pgConfig } from "./db-url";

const URL_ = "postgresql://postgres.abc:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true";
const PEM = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----";

test("with Supabase's CA set, the certificate is checked against it", () => {
  process.env.VM_DATABASE_CA = PEM.replace(/\n/g, "\\n");
  const c = pgConfig(URL_);
  assert.equal(c.ssl?.ca, PEM);
  const u = new URL(c.connectionString);
  assert.equal(u.searchParams.get("sslmode"), null);
  assert.equal(u.searchParams.get("pgbouncer"), "true");
  delete process.env.VM_DATABASE_CA;
});

test("without it, the address is used as it is", () => {
  delete process.env.VM_DATABASE_CA;
  assert.deepEqual(pgConfig(URL_), { connectionString: URL_ });
});

test("the live stream listens over a session connection, never the transaction pooler", async () => {
  const { listenUrl } = await import("./db");
  const saved = { own: process.env.VM_DATABASE_URL, direct: process.env.VM_DATABASE_DIRECT_URL, main: process.env.DATABASE_URL, mainDirect: process.env.DIRECT_URL };
  const set = (name: string, value: string | undefined) => (value === undefined ? delete process.env[name] : (process.env[name] = value));
  try {
    // v2 shares the main database: its DIRECT_URL (session pooler, port 5432), not DATABASE_URL (6543).
    set("VM_DATABASE_URL", undefined);
    set("VM_DATABASE_DIRECT_URL", undefined);
    set("DATABASE_URL", URL_);
    set("DIRECT_URL", "postgresql://postgres.abc:secret@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require");
    assert.match(listenUrl(), /:5432\//);
    // Its own direct connection wins.
    set("VM_DATABASE_DIRECT_URL", "postgresql://own-direct/postgres");
    assert.equal(listenUrl(), "postgresql://own-direct/postgres");
    // A database of its own without a direct one: its own URL, as before.
    set("VM_DATABASE_DIRECT_URL", undefined);
    set("VM_DATABASE_URL", "postgresql://own/postgres");
    assert.equal(listenUrl(), "postgresql://own/postgres");
  } finally {
    set("VM_DATABASE_URL", saved.own);
    set("VM_DATABASE_DIRECT_URL", saved.direct);
    set("DATABASE_URL", saved.main);
    set("DIRECT_URL", saved.mainDirect);
  }
});
