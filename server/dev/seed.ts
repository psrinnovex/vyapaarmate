/**
 * Loads the demo businesses (features/sync/seed.ts) into a LOCAL database, with sign-in accounts.
 * Refuses any database that is not on this machine: never seed a remote or production database.
 * Replaces everything in the "vm" schema. Used by scripts/db/seed.ts and the integration tests.
 */
import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { FIRST_CITIES } from "../../features/cities";
import { seedWorld } from "../../features/sync/seed";
import { TABLES, shopIdOf } from "../sync/store";
import { hashPassword } from "../auth/passwords";
import { newTotpSecret } from "../auth/totp";
import { pepper, recoveryCode, sha256 } from "../auth/tokens";
import { seal } from "../secrets";

export function isLocalDatabase(url: string) {
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host) || host.endsWith(".test");
}

export async function seedLocal(url: string, options: { adminPassword?: string; quiet?: boolean } = {}) {
  if (!isLocalDatabase(url)) throw new Error("Refusing to seed: only databases on this machine may be seeded.");

  const now = Date.now();
  const world = seedWorld(now);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("TRUNCATE vm.row, vm.event, vm.shop_head, vm.mutation, vm.day_stat, vm.session, vm.otp, vm.job, vm.account, vm.attempt, vm.reset_token, vm.recovery_code, vm.media, vm.push_token, vm.webhook, vm.subscription, vm.billing_order, vm.invoice, vm.invoice_counter, vm.gateway_account, vm.order_payment, vm.sandbox_session, vm.mitra_use, vm.wa_message, vm.audit, vm.coupon_use, vm.preregistration CASCADE");
    // The sample shops are open to everyone; a new database starts closed (migration 0026).
    await client.query("DELETE FROM vm.platform_setting WHERE key = 'launch'");
    // They stand in five towns, so the sample opens all over India (features/cities.ts starts with one city).
    await client.query("INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ('cities', $1, 'Sample data') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [JSON.stringify({ ...FIRST_CITIES, everywhere: true })]);
    for (const table of TABLES) {
      const rows = Object.values(world[table] as unknown as Record<string, Record<string, unknown>>);
      if (!rows.length) continue;
      await client.query("INSERT INTO vm.row (tbl, id, shop_id, data) SELECT $1, * FROM unnest($2::text[], $3::text[], $4::jsonb[])", [
        table,
        rows.map((r) => String(r.id)),
        rows.map((r) => shopIdOf(table, r)),
        rows.map((r) => JSON.stringify(r))
      ]);
    }
    const shopIds = [...new Set([...Object.keys(world.shops), "platform"])];
    await client.query("INSERT INTO vm.shop_head (shop_id, seq) SELECT unnest($1::text[]), 0", [shopIds]);
    for (const day of world.history) {
      await client.query("INSERT INTO vm.day_stat (shop_id, day, data) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [day.shopId, day.day, JSON.stringify(day)]);
    }

    // Sign-in accounts: each business owner signs in with the shop's phone; one customer; one admin.
    for (const shop of Object.values(world.shops)) {
      await client.query("INSERT INTO vm.account (id, phone, name, role, shop_id) VALUES ($1, $2, $3, 'owner', $4)", [`a_${shop.id}`, shop.phone, shop.owner, shop.id]);
      await client.query("INSERT INTO vm.owner_shop (account_id, shop_id) VALUES ($1, $2)", [`a_${shop.id}`, shop.id]);
    }
    // Plans: the sample shops' paid month started yesterday (Free shops have no period).
    for (const shop of Object.values(world.shops)) {
      const plan = shop.plan.toLowerCase();
      await client.query(
        `INSERT INTO vm.subscription (shop_id, plan, cycle, status, period_start, period_end)
         VALUES ($1, $2, 'month', 'active', CASE WHEN $2 = 'free' THEN NULL ELSE now() - interval '1 day' END, CASE WHEN $2 = 'free' THEN NULL ELSE now() + interval '29 days' END)`,
        [shop.id, plan]
      );
    }
    await client.query("INSERT INTO vm.account (id, phone, name, role) VALUES ('a_ramesh', '9000001001', 'Ramesh Kumar', 'customer')");
    const adminPassword = options.adminPassword || randomBytes(9).toString("base64url");
    const totp = newTotpSecret();
    await client.query("INSERT INTO vm.account (id, phone, email, name, role, password_hash, totp_secret) VALUES ('a_admin', '9000000001', 'admin@pshrinnovex.in', 'Priya (Admin)', 'admin', $1, $2)", [
      await hashPassword(adminPassword),
      // Sealed as the app keeps it (server/auth/flows.ts sealAuthenticator).
      seal(totp, "totp:a_admin")
    ]);
    const recovery = Array.from({ length: 10 }, () => recoveryCode());
    for (const code of recovery) await client.query("INSERT INTO vm.recovery_code (account_id, code_hash) VALUES ('a_admin', $1)", [sha256(`${code}:${pepper()}`)]);
    await client.query("COMMIT");
    if (options.quiet) return { adminPassword, totp, recovery };
    console.log(`Seeded ${Object.keys(world.shops).length} businesses, ${Object.keys(world.orders).length} orders.`);
    console.log("Owners sign in with their shop phone (9000000101 to 9000000107); the code is printed by the dev server.");
    console.log("Customer: 9000001001.");
    console.log(`Admin: admin@pshrinnovex.in / ${adminPassword}  authenticator secret ${totp}`);
    console.log(`Admin recovery codes: ${recovery.join(" ")}`);
    return { adminPassword, totp, recovery };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}
