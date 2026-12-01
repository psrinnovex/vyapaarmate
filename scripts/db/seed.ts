/**
 * Loads the demo businesses into a LOCAL database, with sign-in accounts:
 *
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate npx tsx scripts/db/seed.ts
 *
 * Refuses any database that is not on this machine.
 */
import { seedLocal } from "../../server/dev/seed";

seedLocal(process.env.VM_DATABASE_URL || process.env.DATABASE_URL || "", { adminPassword: process.env.VM_SEED_ADMIN_PASSWORD }).catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
