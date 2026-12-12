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
