import { randomUUID } from "node:crypto";
import { FESTIVAL_LIMITS, festivalDay, festivalProblem, isReadyArt, plannedFrom, toPlan, type Festival, type ReadyArt } from "@/features/festivals";
import type { AppName, PlatformFacts } from "@/features/platform";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { iconReady } from "@/server/media/service";
import { loadPlatform, savedParts } from "@/server/platform";
import type { Grant } from "@/server/sync/visibility";
import { recordAudit } from "./audit";
import { bad } from "./platform";
import { requireTeamAction, requireTeamSees } from "./roles";

/**
 * The app icon and the festivals, set on Icon and festivals in the team console (features/festivals.ts).
 * Each change is checked here, written with its audit entry in one transaction and live at once.
 */

const APPS: Record<AppName, string> = { customer: "VyapaarMate", business: "VyapaarMate Business" };
const NO_ICONS: PlatformFacts["icons"] = { customer: null, business: null };

/** What the page shows: both everyday icons and every festival that is not over. */
export async function lookBoard(grant: Grant) {
  requireTeamSees(grant, "settings.see");
  const { icons, festivals } = await savedParts();
  const changes = await query<{ key: string; updated_at: Date; updated_by: string }>("SELECT key, updated_at, updated_by FROM vm.platform_setting WHERE key IN ('icons', 'festivals')");
  return {
    icons: { ...NO_ICONS, ...icons },
    festivals: live(festivals ?? []),
    /** Who changed each part last, and when. */
    changed: Object.fromEntries(changes.map((c) => [c.key, { at: c.updated_at.getTime(), by: c.updated_by }])) as Partial<Record<"icons" | "festivals", { at: number; by: string }>>
  };
}

export type LookBoard = Awaited<ReturnType<typeof lookBoard>>;

/** A festival that is over leaves the list; the audit log keeps what was planned. */
const live = (list: Festival[]) => list.filter((f) => f.until > Date.now()).sort((a, b) => a.day - b.day);

/** Changes one part from what is saved now, one change at a time, so two people don't undo each other. */
async function change<T>(grant: Grant, key: "icons" | "festivals", empty: T, next: (now: T) => { value: T; did: string }) {
  requireTeamAction(grant, "platform.look");
  await tx(async (db) => {
    // The row may not exist yet, so the lock is on the key.
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`vm.platform_setting.${key}`]);
    const { rows } = await db.query<{ value: T }>("SELECT value FROM vm.platform_setting WHERE key = $1", [key]);
    const { value, did } = next(rows[0]?.value ?? empty);
    await db.query("INSERT INTO vm.platform_setting (key, value, updated_by) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by", [
      key,
      JSON.stringify(value),
      grant.name || "VyapaarMate team"
    ]);
    await recordAudit({ grant, kind: "settings", did, on: "VyapaarMate" }, db);
  });
  await loadPlatform({ fresh: true });
}

async function known(icon: string | null) {
  if (icon !== null && !isReadyArt(icon) && !(await iconReady(icon))) throw bad("That picture was not uploaded. Choose it again");
}

/** The icon an app has every day: an uploaded picture, or null for VyapaarMate's own. */
export async function saveIcon(grant: Grant, apps: AppName[], icon: string | null) {
  requireTeamAction(grant, "platform.look");
  // A theme on every day would outlive its festival, on home screens too.
  if (isReadyArt(icon)) throw bad("A festival's icon goes with its days. Plan the festival instead");
  await known(icon);
  await change(grant, "icons", NO_ICONS, (now) => {
    if (apps.every((app) => now[app] === icon)) throw bad("That is the icon now");
    return { value: { ...NO_ICONS, ...now, ...Object.fromEntries(apps.map((app) => [app, icon])) }, did: `App icon of ${apps.map((app) => APPS[app]).join(" and ")}: ${icon ? "an uploaded picture" : "VyapaarMate's own"}` };
  });
}

const words = (text: string) => text.replace(/\s+/g, " ").trim();

/** Plans a festival, or changes a planned one (`id`). */
export async function saveFestival(grant: Grant, id: string | null, input: Omit<Festival, "id">) {
  requireTeamAction(grant, "platform.look");
  const festival: Omit<Festival, "id"> = {
    ...input,
    name: words(input.name),
    customers: input.customers && { ...input.customers, text: words(input.customers.text) },
    businesses: input.businesses && { text: words(input.businesses.text) }
  };
  const problem = festivalProblem(festival, Date.now());
  if (problem) throw bad(problem);
  await known(festival.icons.customer);
  await known(festival.icons.business);
  await change<Festival[]>(grant, "festivals", [], (now) => {
    const list = live(now);
    if (id && !list.some((f) => f.id === id)) throw new HttpError(404, "This festival is no longer planned");
    if (!id && list.length >= FESTIVAL_LIMITS.planned) throw bad(`At most ${FESTIVAL_LIMITS.planned} festivals can be planned at a time`);
    if (list.some((f) => f.id !== id && f.day === festival.day && f.name.toLowerCase() === festival.name.toLowerCase())) throw bad(`${festival.name} is already planned for that day`);
    const saved: Festival = id ? { id, ...festival } : planned(festival);
    const shown = `shown from ${festivalDay(festival.from)} to ${festivalDay(festival.until - 1)}`;
    return { value: live([...list.filter((f) => f.id !== id), saved]), did: `Festival ${id ? "changed" : "planned"}: ${festival.name} on ${festivalDay(festival.day)}, ${shown}` };
  });
}

const planned = (festival: Omit<Festival, "id">): Festival => ({ id: `fs_${randomUUID().slice(0, 8)}`, ...festival });

/** Plans festivals from the ready calendar as they are; one that is planned already or over is left out. */
export const planReady = (grant: Grant, arts: ReadyArt[]) =>
  change<Festival[]>(grant, "festivals", [], (now) => {
    const list = live(now);
    const add = toPlan(list, Date.now()).filter((ready) => arts.includes(ready.art)).map((ready) => planned(plannedFrom(ready)));
    if (!add.length) throw bad("These festivals are already planned");
    if (list.length + add.length > FESTIVAL_LIMITS.planned) throw bad(`At most ${FESTIVAL_LIMITS.planned} festivals can be planned at a time`);
    return { value: live([...list, ...add]), did: `Festivals planned from the ready calendar: ${add.map((f) => f.name).join(", ")}` };
  });

export const removeFestival = (grant: Grant, id: string) =>
  change<Festival[]>(grant, "festivals", [], (now) => {
    const festival = now.find((f) => f.id === id);
    if (!festival) throw new HttpError(404, "This festival is no longer planned");
    return { value: live(now.filter((f) => f !== festival)), did: `Festival removed: ${festival.name} on ${festivalDay(festival.day)}` };
  });
