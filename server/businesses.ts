import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { publicAccount, type Session } from "@/server/auth/session";
import { businessLimit, planOf } from "@/features/sync/businesses";
import { cardPhotos } from "@/features/shop-card";
import type { PlanId } from "@/features/billing/plans";
import type { ShopStatus } from "@/features/sync/model";
import type { Grant } from "@/server/sync/visibility";

/**
 * The businesses a signed-in person works on. An owner may register more than one, each checked by
 * the VyapaarMate team on its own, and picks which one each device works on (vm.session.shop_id);
 * staff work for one business only.
 */

export interface BusinessEntry {
  id: string;
  name: string;
  local: string;
  script: string;
  kind: string;
  area: string;
  city: string;
  status: ShopStatus;
  reviewNote: string;
  role: "owner" | "staff";
  current: boolean;
  plan: PlanId;
  phone: string;
  /** The logo and the photos the business's card shows, as on the customer's Home. */
  logo: string;
  photos: string[];
}

type ShopRow = { id: string; data: Record<string, unknown> | null; plan?: string | null };

const text = (value: unknown) => (typeof value === "string" ? value : "");

export async function listBusinesses(session: Session): Promise<BusinessEntry[]> {
  const { account } = session;
  let rows: ShopRow[] = [];
  if (account.role === "owner") {
    rows = await query<ShopRow>(
      `SELECT o.shop_id AS id, r.data, s.plan FROM vm.owner_shop o LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = o.shop_id
         LEFT JOIN vm.subscription s ON s.shop_id = o.shop_id
        WHERE o.account_id = $1 ORDER BY o.created_at, o.shop_id`,
      [account.id]
    );
  } else if (account.role === "staff" && account.shop_id) {
    rows = await query<ShopRow>("SELECT id, data FROM vm.row WHERE tbl = 'shops' AND id = $1", [account.shop_id]);
  }
  return rows
    .filter((row): row is ShopRow & { data: Record<string, unknown> } => row.data !== null)
    .map(({ id, data, plan }) => ({
      id,
      name: text(data.name),
      local: text(data.local),
      script: text(data.script),
      kind: text(data.kind),
      area: text(data.area),
      city: text(data.city),
      status: (["APPROVED", "PENDING", "REJECTED", "CLOSED"].includes(text(data.status)) ? data.status : "PENDING") as BusinessEntry["status"],
      reviewNote: text(data.reviewNote),
      role: account.role === "owner" ? "owner" : "staff",
      current: id === account.shop_id,
      plan: planOf(plan ?? data.plan),
      phone: text(data.phone),
      logo: text(data.logo),
      photos: cardPhotos({ logo: text(data.logo), cover: text(data.cover), photos: Array.isArray(data.photos) ? data.photos.filter((p): p is string => typeof p === "string") : [] })
    }));
}

/** Makes this device work on another of the owner's businesses; answers with the account as it now reads. */
export async function switchBusiness(session: Session, shopId: string) {
  const { account } = session;
  const owned = account.role === "owner" ? await query("SELECT 1 FROM vm.owner_shop WHERE account_id = $1 AND shop_id = $2", [account.id, shopId]) : [];
  if (!owned.length) throw new HttpError(403, "That is not one of your businesses.");
  await query("UPDATE vm.session SET shop_id = $2 WHERE token_hash = $1", [session.tokenHash, shopId]);
  return publicAccount({ ...account, shop_id: shopId });
}

/** For the team reviewing a business: the other businesses its owner runs or has sent, oldest first. */
export async function sameOwner(grant: Grant, shopId: string) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
  const rows = await query<ShopRow>(
    `SELECT o2.shop_id AS id, r.data FROM vm.owner_shop o
       JOIN vm.owner_shop o2 ON o2.account_id = o.account_id AND o2.shop_id <> o.shop_id
       LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = o2.shop_id
      WHERE o.shop_id = $1 ORDER BY o2.created_at, o2.shop_id`,
    [shopId]
  );
  return rows
    .filter((row): row is { id: string; data: Record<string, unknown> } => row.data !== null)
    .map(({ id, data }) => ({ id, name: text(data.name), area: text(data.area), city: text(data.city), status: text(data.status) || "PENDING" }));
}

/**
 * Why this person can't register another business yet (their plans allow no more), or null. Run in the
 * registering transaction, which holds a lock on the account so two at once can't pass together.
 */
export async function moreBusinessesNote(db: { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }> }, accountId: string) {
  await db.query("SELECT pg_advisory_xact_lock(hashtext('vm.owner:' || $1))", [accountId]);
  const { rows } = await db.query("SELECT coalesce(s.plan, 'free') AS plan FROM vm.owner_shop o LEFT JOIN vm.subscription s ON s.shop_id = o.shop_id WHERE o.account_id = $1", [accountId]);
  return businessLimit((rows as { plan: string }[]).map((r) => planOf(r.plan))).note;
}
