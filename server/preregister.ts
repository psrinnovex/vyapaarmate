import { randomInt } from "node:crypto";
import { openInPin, type Served } from "@/features/areas";
import { PRE_FIELDS, preProblem, type PreKind, type PreRegistration } from "@/features/launch";
import { platformFacts } from "@/features/platform";
import { cleanPhone, istDay } from "@/features/sync/model";
import { checkAttempts, failAttempt } from "@/server/auth/limits";
import { tx, query } from "@/server/db";
import { HttpError } from "@/server/http";
import { recordAudit } from "@/server/admin/audit";
import { requireTeamAction, requireTeamSees } from "@/server/admin/roles";
import { invitedKeys } from "@/server/launch-state";
import { codeRoutes } from "@/server/notify/senders";
import { launchOpen } from "@/server/platform";
import type { Grant } from "@/server/sync/visibility";

/**
 * Pre-registrations (vm.preregistration): the public form writes them, the team reads them in the team
 * console. The number typed on the form was never checked with a code, so it signs nobody in and the
 * answer never says whether a number was already there.
 */

const LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newRef = () => `PR-${Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;
const line = (value: string) => value.replace(/\s+/g, " ").trim();

export interface PreRegisterInput extends PreRegistration {
  lang: string;
  source: string | null;
  website?: string;
}

/** Saves the form and answers with a reference. Sent again with the same number, it corrects what was there. */
export async function preRegister(input: PreRegisterInput, ip: string): Promise<{ ref: string }> {
  if (input.website) return { ref: newRef() };
  for (const field of PRE_FIELDS) {
    const problem = preProblem(field, input);
    if (problem) throw new HttpError(400, problem, { field });
  }
  const phone = cleanPhone(input.phone);
  const shop = input.kind === "shop";
  // Whole streets share one address on Indian mobile networks, so the limit by address is wide and the one by number is not.
  const counted = [`pre:ip:${ip}`, `pre:phone:${phone}`];
  await checkAttempts(counted[0], 200, 60);
  await checkAttempts(counted[1], 5, 24 * 60);
  await failAttempt(...counted);
  const values = [input.kind, line(input.name), phone, line(input.email).toLowerCase() || null, shop ? line(input.shopName) : null, shop ? input.shopKind : null, line(input.town), input.pin.trim(), input.lang, input.source];
  for (let i = 0; i < 5; i++) {
    const [row] = await query<{ id: string }>(
      `INSERT INTO vm.preregistration (id, kind, name, phone, email, shop_name, shop_kind, town, pin, lang, source)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11 WHERE NOT EXISTS (SELECT 1 FROM vm.preregistration WHERE id = $1)
       ON CONFLICT (kind, phone) DO UPDATE SET name = EXCLUDED.name, email = coalesce(EXCLUDED.email, preregistration.email), shop_name = EXCLUDED.shop_name,
         shop_kind = EXCLUDED.shop_kind, town = EXCLUDED.town, pin = EXCLUDED.pin, lang = EXCLUDED.lang, agreed_at = now()
       RETURNING id`,
      [newRef(), ...values]
    );
    if (row) return { ref: row.id };
  }
  throw new HttpError(503, "We couldn't save that just now. Try again in a moment");
}

// ---------------------------------------------------------------- the team's list

export interface PreRow {
  id: string;
  kind: PreKind;
  name: string;
  phone: string;
  email: string | null;
  shopName: string | null;
  shopKind: string | null;
  town: string;
  pin: string;
  lang: string;
  source: string | null;
  at: number;
  contactedAt: number | null;
  contactedBy: string | null;
  /** On the list of people who may use VyapaarMate before it opens (Settings, Launch). */
  letIn: boolean;
  /** Outside the open areas (Settings, Areas): waiting for VyapaarMate to reach their area. */
  soon: boolean;
}

/** People waiting outside the open areas, by their PIN code. */
export interface WaitingArea {
  pin: string;
  /** The area most of them wrote, "Jayanagar", and the town after it, or "" when they wrote one name only. */
  area: string;
  city: string;
  shops: number;
  customers: number;
}

export interface PreFilter {
  kind?: PreKind | null;
  todo?: boolean;
  /** What the PIN code starts with. */
  area?: string | null;
  find?: string;
  page?: number;
}

export const PRE_PAGE = 25;

const COLUMNS = "id, kind, name, phone, email, shop_name, shop_kind, town, pin, lang, source, created_at, contacted_at, contacted_by";
interface Saved {
  id: string;
  kind: PreKind;
  name: string;
  phone: string;
  email: string | null;
  shop_name: string | null;
  shop_kind: string | null;
  town: string;
  pin: string;
  lang: string;
  source: string | null;
  created_at: Date;
  contacted_at: Date | null;
  contacted_by: string | null;
}
const shown = (r: Saved): PreRow => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  phone: r.phone,
  email: r.email,
  shopName: r.shop_name,
  shopKind: r.shop_kind,
  town: r.town,
  pin: r.pin,
  lang: r.lang,
  source: r.source,
  at: r.created_at.getTime(),
  contactedAt: r.contacted_at?.getTime() ?? null,
  contactedBy: r.contacted_by,
  letIn: invitedKeys().some((key) => key === r.phone || key === r.email),
  soon: !openInPin(platformFacts().served, r.pin)
});

function where({ kind, todo, area, find }: PreFilter) {
  const values: unknown[] = [];
  const parts: string[] = [];
  if (kind) parts.push(`kind = $${values.push(kind)}`);
  if (todo) parts.push("contacted_at IS NULL");
  if (area && /^\d{1,6}$/.test(area)) parts.push(`pin LIKE $${values.push(`${area}%`)}`);
  const text = (find ?? "").trim().slice(0, 60);
  if (text) {
    const like = `$${values.push(`%${text.replace(/[\\%_]/g, "\\$&")}%`)}`;
    const digits = text.replace(/\D/g, "");
    parts.push(`(name ILIKE ${like} OR shop_name ILIKE ${like} OR town ILIKE ${like} OR pin LIKE ${like} OR email ILIKE ${like} OR id ILIKE ${like}${digits.length >= 4 ? ` OR phone LIKE $${values.push(`%${digits.slice(-10)}%`)}` : ""})`);
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", values };
}

/** Names as most people wrote them; one written all in small letters gets its capitals. */
const written = (part: string) => `mode() WITHIN GROUP (ORDER BY CASE WHEN ${part} = lower(${part}) THEN initcap(${part}) ELSE ${part} END)`;

/** Where people outside the open areas wait, the most first: where to open next. */
async function waitingAreas({ everywhere, cities }: Served): Promise<WaitingArea[]> {
  if (everywhere) return [];
  return query<WaitingArea>(
    `SELECT pin, ${written("trim(split_part(town, ',', 1))")} AS area, ${written("trim(CASE WHEN town LIKE '%,%' THEN split_part(town, ',', -1) ELSE '' END)")} AS city,
            count(*) FILTER (WHERE kind = 'shop')::int AS shops, count(*) FILTER (WHERE kind = 'customer')::int AS customers
       FROM vm.preregistration WHERE NOT (pin LIKE ANY ($1::text[]))
      GROUP BY pin ORDER BY count(*) FILTER (WHERE kind = 'shop') DESC, count(*) DESC, pin LIMIT 24`,
    [cities.flatMap((area) => area.pins).map((start) => `${start}%`)]
  );
}

/** One page of the list, newest first, with the totals over everything. */
export async function listPreRegistrations(grant: Grant, filter: PreFilter) {
  requireTeamSees(grant, "prereg.see");
  const { sql, values } = where(filter);
  const page = Math.max(0, Math.floor(filter.page ?? 0));
  const rows = await query<Saved>(`SELECT ${COLUMNS} FROM vm.preregistration ${sql} ORDER BY created_at DESC, id LIMIT ${PRE_PAGE} OFFSET ${page * PRE_PAGE}`, values);
  const [{ n }] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM vm.preregistration ${sql}`, values);
  const [totals] = await query<{ shops: number; customers: number; today: number; todo: number; poster: number }>(
    `SELECT count(*) FILTER (WHERE kind = 'shop')::int AS shops, count(*) FILTER (WHERE kind = 'customer')::int AS customers,
            count(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date)::int AS today,
            count(*) FILTER (WHERE contacted_at IS NULL)::int AS todo, count(*) FILTER (WHERE source = 'poster')::int AS poster
       FROM vm.preregistration`
  );
  return { rows: rows.map(shown), total: n, page, size: PRE_PAGE, totals, areas: await waitingAreas(platformFacts().served), open: await launchOpen(), phoneCodes: codeRoutes().phone };
}
export type PreList = Awaited<ReturnType<typeof listPreRegistrations>>;

async function one(id: string) {
  const [row] = await query<Saved>(`SELECT ${COLUMNS} FROM vm.preregistration WHERE id = $1`, [id]);
  if (!row) throw new HttpError(404, "That pre-registration was removed");
  return row;
}

/** Marks that someone on the team called or wrote to them, or takes the mark back. */
export async function markContacted(grant: Grant, id: string, contacted: boolean) {
  requireTeamAction(grant, "prereg.contacted");
  await one(id);
  await query("UPDATE vm.preregistration SET contacted_at = CASE WHEN $2 THEN now() END, contacted_by = CASE WHEN $2 THEN $3 END WHERE id = $1", [id, contacted, grant.name || "VyapaarMate team"]);
}

/** Erases one, when the person asks. The audit log keeps the reference only. */
export async function removePreRegistration(grant: Grant, id: string) {
  requireTeamAction(grant, "prereg.remove");
  await one(id);
  await tx(async (db) => {
    await db.query("DELETE FROM vm.preregistration WHERE id = $1", [id]);
    await recordAudit({ grant, kind: "data", did: "Pre-registration removed", on: id }, db);
  });
}

/** A cell for a spreadsheet: quoted, and never read as a formula. */
const cell = (value: string | number | null) => {
  const text = value === null ? "" : String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** The whole filtered list as a CSV file. It holds people's numbers, so only an Admin may take it, and the audit log says so. */
export async function exportPreRegistrations(grant: Grant, filter: PreFilter) {
  requireTeamAction(grant, "prereg.export");
  const { sql, values } = where(filter);
  const rows = (await query<Saved>(`SELECT ${COLUMNS} FROM vm.preregistration ${sql} ORDER BY created_at DESC, id`, values)).map(shown);
  await recordAudit({ grant, kind: "export", did: `Downloaded ${rows.length} pre-registration${rows.length === 1 ? "" : "s"}`, on: "Pre-registrations" });
  const head = ["Reference", "Kind", "Name", "Mobile", "Email", "Business", "Kind of business", "Area and town", "PIN code", "Open there", "Language", "Came from", "Date", "Contacted"];
  const lines = rows.map((r) => [r.id, r.kind === "shop" ? "Business" : "Customer", r.name, r.phone, r.email, r.shopName, r.shopKind, r.town, r.pin, r.soon ? "Not yet" : "Yes", r.lang, r.source, istDay(r.at), r.contactedAt ? istDay(r.contactedAt) : null].map(cell).join(","));
  return `\uFEFF${[head.map(cell).join(","), ...lines].join("\r\n")}\r\n`;
}
