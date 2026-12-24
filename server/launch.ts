import { NOT_OPEN } from "@/features/launch";
import { readSession, sessionActive } from "@/server/auth/session";
import { checkAttempts, failAttempt } from "@/server/auth/limits";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { invitedKeys } from "@/server/launch-state";
import { launchOpen } from "@/server/platform";

/**
 * The doors before launch: whether someone may use the website, the API and the apps while VyapaarMate
 * is closed to the public. The team always may. So may a person whose phone number or email an Admin
 * invited (Settings, Launch), and the staff of a business that such a person owns.
 */

interface Person {
  phone: string | null;
  email: string | null;
  role?: string;
}

async function invited({ phone, email, role }: Person) {
  if (role === "admin") return true;
  const keys = invitedKeys();
  if ((phone && keys.includes(phone)) || (email && keys.includes(email))) return true;
  // Signing in by email while the number is on the list (or the other way round), and invited businesses' staff.
  const rows = await query(
    `SELECT 1 FROM vm.account a
      WHERE (a.phone = $1 OR a.email = $2)
        AND (a.role = 'admin' OR a.phone = ANY($3) OR a.email = ANY($3)
             OR (a.role = 'staff' AND EXISTS (SELECT 1 FROM vm.owner_shop s JOIN vm.account o ON o.id = s.account_id
                                               WHERE s.shop_id = a.shop_id AND (o.phone = ANY($3) OR o.email = ANY($3)))))
      LIMIT 1`,
    [phone, email, keys]
  );
  return rows.length > 0;
}

/** Whether whoever sent this request may see more than the public pages. */
export async function mayEnter(request: Request) {
  if (await launchOpen()) return true;
  const session = await readSession(request);
  return sessionActive(session) && (await invited(session.account));
}

const closed = () => new HttpError(403, NOT_OPEN, { closed: true });

/** For the API: stops a request from someone who may not come in yet. */
export async function requireEntry(request: Request) {
  if (!(await mayEnter(request))) throw closed();
}

/**
 * Whether someone may come in, by the number or email they gave the team: asked before any form opens
 * to them and before a code is sent. Whole streets share one address on Indian mobile networks, so the
 * count of refusals by address is wide.
 */
export async function onTheList(person: Person, ip: string) {
  if (await launchOpen()) return true;
  const key = `invited:ip:${ip}`;
  await checkAttempts(key, 200, 60);
  if (await invited(person)) return true;
  await failAttempt(key);
  return false;
}

export async function requireOnTheList(person: Person, ip: string) {
  if (!(await onTheList(person, ip))) throw closed();
}

/** For sign-in: stops someone who couldn't use anything once signed in. */
export async function requireInvited(person: Person) {
  if (!(await launchOpen()) && !(await invited(person))) throw closed();
}
