import { cleanPhone, phonePattern } from "@/features/sync/model";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import type { Session } from "@/server/auth/session";
import { newId } from "@/server/auth/tokens";
import { limitsWith, type PlanId } from "@/features/billing/plans";

/**
 * A business's people. The owner (and managers) add staff by phone number; staff sign in to the
 * business app or console with that number and a code, and act for the business. Removing someone
 * signs out all their devices.
 */

export const JOBS = ["Manager", "Cashier", "Receptionist", "Service staff", "Kitchen"] as const;

function shopOf(session: Session) {
  const { account } = session;
  const manager = account.role === "owner" || (account.role === "staff" && (account as { job?: string | null }).job === "Manager");
  if (!account.shop_id || !manager) throw new HttpError(403, "Only the owner or a manager can change the team.");
  return account.shop_id;
}

export async function listTeam(session: Session) {
  const shopId = session.account.shop_id;
  if (!shopId || (session.account.role !== "owner" && session.account.role !== "staff")) throw new HttpError(403, "Only the business's people can see the team.");
  const rows = await query<{ id: string; name: string; phone: string | null; role: string; job: string | null; last: Date | null }>(
    `SELECT a.id, a.name, a.phone, a.role, a.job, max(s.last_seen) AS last
       FROM vm.account a LEFT JOIN vm.session s ON s.account_id = a.id
      WHERE a.disabled_at IS NULL AND ((a.shop_id = $1 AND a.role IN ('owner', 'staff'))
         OR (a.role = 'owner' AND EXISTS (SELECT 1 FROM vm.owner_shop o WHERE o.account_id = a.id AND o.shop_id = $1)))
      GROUP BY a.id ORDER BY a.role = 'owner' DESC, a.created_at`,
    [shopId]
  );
  return rows.map((r) => ({ id: r.id, name: r.name, phone: r.phone, role: r.role === "owner" ? "Owner" : r.job || "Service staff", lastActive: r.last ? new Date(r.last).getTime() : null, you: r.id === session.account.id }));
}

export async function addPerson(session: Session, input: { name: string; phone: string; job: string }) {
  const shopId = shopOf(session);
  const phone = cleanPhone(input.phone);
  if (!phonePattern.test(phone)) throw new HttpError(400, "Enter a 10-digit Indian mobile number.");
  if (!JOBS.includes(input.job as (typeof JOBS)[number])) throw new HttpError(400, "Choose a role.");
  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) throw new HttpError(400, "Enter their name.");
  const id = await tx(async (db) => {
    const { rows } = await db.query("SELECT id, role, shop_id FROM vm.account WHERE phone = $1 FOR UPDATE", [phone]);
    const found = rows[0] as { id: string; role: string; shop_id: string | null } | undefined;
    if (found?.shop_id === shopId) throw new HttpError(409, "This number is already on your team.");
    // Staff phones are limited by the plan (Free: owner only; Growth: 3; Pro: 10; plus paid extras).
    const [sub] = (await db.query("SELECT plan, addons FROM vm.subscription WHERE shop_id = $1", [shopId])).rows as { plan: PlanId; addons: Record<string, number> }[];
    const seats = limitsWith(sub?.plan ?? "free", sub?.addons ?? {}).staffSeats;
    const used = Number((await db.query("SELECT count(*) AS n FROM vm.account WHERE shop_id = $1 AND role = 'staff' AND disabled_at IS NULL", [shopId])).rows[0].n);
    if (used >= seats) throw new HttpError(409, seats === 0 ? "Staff phones come with Growth and Pro. On Free, only the owner signs in." : `Your plan has ${seats} staff ${seats === 1 ? "phone" : "phones"}. Add one more from Plan and billing.`);
    if (found?.shop_id || found?.role === "admin") throw new HttpError(409, "This number works for another business on VyapaarMate. Ask them to leave it first.");
    if (found) {
      await db.query("UPDATE vm.account SET role = 'staff', shop_id = $2, job = $3, name = CASE WHEN name = '' THEN $4 ELSE name END WHERE id = $1", [found.id, shopId, input.job, name]);
      return found.id;
    }
    const fresh = newId("a");
    await db.query("INSERT INTO vm.account (id, phone, name, role, shop_id, job) VALUES ($1, $2, $3, 'staff', $4, $5)", [fresh, phone, name, shopId, input.job]);
    return fresh;
  });
  const [shop] = await query<{ name: string }>("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://vyapaarmate.in";
  await enqueue("team.invite", { phone, text: `${session.account.name || "The owner"} added you to ${shop?.name ?? "their shop"} on VyapaarMate as ${input.job}. Sign in with this number: ${base}/console/sign-in` }, { shopId, dedupe: `invite:${shopId}:${phone}:${Date.now()}` });
  return id;
}

export async function updatePerson(session: Session, id: string, input: { name?: string; job?: string }) {
  const shopId = shopOf(session);
  if (input.job !== undefined && !JOBS.includes(input.job as (typeof JOBS)[number])) throw new HttpError(400, "Choose a role.");
  const rows = await query("UPDATE vm.account SET name = coalesce($3, name), job = coalesce($4, job) WHERE id = $1 AND shop_id = $2 AND role = 'staff' RETURNING id", [id, shopId, input.name?.trim().slice(0, 80) || null, input.job ?? null]);
  if (!rows.length) throw new HttpError(404, "That person is not on your team.");
}

export async function removePerson(session: Session, id: string) {
  const shopId = shopOf(session);
  if (id === session.account.id) throw new HttpError(400, "You can't remove yourself.");
  await tx(async (db) => {
    const { rows } = await db.query("UPDATE vm.account SET role = 'customer', shop_id = NULL, job = NULL WHERE id = $1 AND shop_id = $2 AND role = 'staff' RETURNING id", [id, shopId]);
    if (!rows.length) throw new HttpError(404, "That person is not on your team.");
    await db.query("DELETE FROM vm.session WHERE account_id = $1", [id]);
    await db.query("DELETE FROM vm.push_token WHERE account_id = $1 AND app = 'business'", [id]);
  });
}
