/**
 * The VyapaarMate team's access (team console). Everyone on the team has a role, each role belongs to
 * a team, and a role is a list of permissions: what its people may see and what they may do. Ready-made
 * roles are below; an Admin changes what a role may do, or adds one, on Team and access (vm.team_role,
 * server/admin/team-roles.ts). The server reads the role on every request, sends only what it may see
 * and checks every action; the console shows the same.
 *
 * Admin is not a list: it is everything, now and later. An account without a role is an Admin (the
 * first accounts). A role nobody can find any more is no access at all.
 */

interface Permit {
  key: string;
  /** What a tick says on Team and access. */
  label: string;
  /** The same in a word or two, for a role's one-line summary. "" for seeing. */
  short: string;
}

/** Every permission, by the part of the console it opens. The first of each area is seeing it; the rest need it. */
export const ACCESS_AREAS = [
  {
    name: "Support",
    permits: [
      { key: "support.see", label: "See the support inbox, complaints and listing reports", short: "" },
      { key: "support.reply", label: "Answer tickets, acknowledge complaints and write team notes", short: "answer" },
      { key: "support.assign", label: "Assign tickets, and write to a business first", short: "assign" },
      { key: "support.listings", label: "Hide a reported listing, put it back and close the report", short: "hide listings" }
    ]
  },
  {
    name: "Shops",
    permits: [
      { key: "shops.see", label: "See every shop, its owner's details and its notes", short: "" },
      { key: "shops.review", label: "Open documents, approve applications and check changed details", short: "approve" },
      { key: "shops.update", label: "Correct a shop's pin and reach", short: "correct pins" },
      { key: "shops.suspend", label: "Suspend a shop and lift a suspension", short: "suspend" }
    ]
  },
  {
    name: "Orders and payments",
    permits: [{ key: "orders.see", label: "Look up orders, their customers and their payments", short: "" }]
  },
  {
    name: "Plans and billing",
    permits: [
      { key: "billing.see", label: "See plans, invoices, prepaid balances and coupons", short: "" },
      { key: "billing.record", label: "Record or turn down a payment made to VyapaarMate directly", short: "record payments" },
      { key: "billing.refund", label: "Refund, give free days and correct a prepaid balance", short: "refund" },
      { key: "billing.coupons", label: "Make coupons and pause them", short: "coupons" }
    ]
  },
  {
    name: "Pre-registrations",
    permits: [
      { key: "prereg.see", label: "See who pre-registered, with their numbers", short: "" },
      { key: "prereg.contact", label: "Mark someone as contacted", short: "contact" },
      { key: "prereg.manage", label: "Download the list and take people off it", short: "download" }
    ]
  },
  {
    name: "System",
    permits: [
      { key: "system.see", label: "See system health, the AI engine and WhatsApp templates", short: "" },
      { key: "system.fix", label: "Mark a problem as solved or mute it", short: "close problems" }
    ]
  },
  {
    name: "Settings",
    permits: [
      { key: "settings.see", label: "See Settings", short: "" },
      { key: "settings.company", label: "Change the company's details", short: "company" },
      { key: "settings.prices", label: "Change plan prices", short: "prices" },
      { key: "settings.apps", label: "Change app versions and the notice in the apps", short: "apps" },
      { key: "settings.look", label: "Change the app icon and plan festivals", short: "icon and festivals" },
      { key: "settings.launch", label: "Open VyapaarMate, set the launch day and let people in early", short: "launch" },
      { key: "settings.pause", label: "Pause orders, sign-ups, offers or Mitra for everyone", short: "pause" }
    ]
  },
  {
    name: "Data incidents and deletions",
    permits: [
      { key: "data.see", label: "See deleted accounts and data incidents", short: "" },
      { key: "data.incident", label: "Run a data incident from start to close", short: "run incidents" }
    ]
  },
  {
    name: "Audit log",
    permits: [{ key: "audit.see", label: "See everything the team did", short: "" }]
  }
] as const satisfies readonly { name: string; permits: readonly Permit[] }[];

export type Permission = (typeof ACCESS_AREAS)[number]["permits"][number]["key"];
/** What someone on the team may see and do: everything (an Admin), or a list. */
export type TeamAccess = "all" | Permission[];

export const PERMISSIONS: readonly Permission[] = ACCESS_AREAS.flatMap((a) => a.permits.map((p) => p.key));
/** The permission to see the area that each permission is in. */
const SEE = new Map<Permission, Permission>(ACCESS_AREAS.flatMap((a) => a.permits.map((p) => [p.key, a.permits[0].key] as const)));

/** A list as it is kept: known permissions once each, in order, with the seeing that each doing needs. */
export function wholeAccess(list: readonly string[]): Permission[] {
  const want = new Set<string>(list);
  for (const p of PERMISSIONS) if (want.has(p)) want.add(SEE.get(p)!);
  return PERMISSIONS.filter((p) => want.has(p));
}

/** A tick put on or taken off: doing brings its seeing, and without seeing the doing goes too. */
export function toggleAccess(list: readonly Permission[], key: Permission, on: boolean): Permission[] {
  return on ? wholeAccess([...list, key]) : list.filter((p) => p !== key && SEE.get(p) !== key);
}

export const ADMIN_ROLE = "Admin";
export const TEAMS = ["Management", "Support", "Onboarding", "Operations", "Finance", "Growth", "Legal and safety", "Technology"] as const;

interface ReadyRole {
  name: string;
  team: (typeof TEAMS)[number];
  access: readonly Permission[];
}

/** The roles VyapaarMate comes with, besides Admin. */
export const READY_ROLES: readonly ReadyRole[] = [
  { name: "Viewer", team: "Management", access: ["support.see", "shops.see", "orders.see", "billing.see", "prereg.see", "system.see", "settings.see", "data.see", "audit.see"] },
  { name: "Support agent", team: "Support", access: ["support.see", "support.reply", "shops.see", "orders.see", "prereg.see", "prereg.contact"] },
  { name: "Support lead", team: "Support", access: ["support.see", "support.reply", "support.assign", "support.listings", "shops.see", "shops.review", "shops.update", "orders.see", "prereg.see", "prereg.contact", "system.see", "system.fix"] },
  { name: "Onboarding executive", team: "Onboarding", access: ["shops.see", "shops.review", "shops.update", "prereg.see", "prereg.contact"] },
  { name: "Onboarding lead", team: "Onboarding", access: ["support.see", "support.reply", "shops.see", "shops.review", "shops.update", "prereg.see", "prereg.contact", "prereg.manage"] },
  { name: "Operations manager", team: "Operations", access: ["support.see", "support.reply", "support.assign", "support.listings", "shops.see", "shops.review", "shops.update", "shops.suspend", "orders.see", "prereg.see", "prereg.contact", "prereg.manage", "system.see", "settings.see", "settings.pause", "audit.see"] },
  { name: "Accountant", team: "Finance", access: ["shops.see", "orders.see", "billing.see", "billing.record"] },
  { name: "Finance manager", team: "Finance", access: ["shops.see", "orders.see", "billing.see", "billing.record", "billing.refund", "billing.coupons", "settings.see", "settings.prices"] },
  { name: "Growth executive", team: "Growth", access: ["shops.see", "prereg.see", "prereg.contact"] },
  { name: "Growth manager", team: "Growth", access: ["shops.see", "orders.see", "billing.see", "billing.coupons", "prereg.see", "prereg.contact", "prereg.manage", "settings.see", "settings.apps", "settings.look", "settings.launch"] },
  { name: "Grievance officer", team: "Legal and safety", access: ["support.see", "support.reply", "support.assign", "support.listings", "shops.see", "shops.suspend", "orders.see", "data.see", "data.incident", "audit.see"] },
  { name: "Engineer", team: "Technology", access: ["shops.see", "system.see", "system.fix"] },
  { name: "Engineering lead", team: "Technology", access: ["shops.see", "orders.see", "system.see", "system.fix", "settings.see", "settings.apps", "settings.pause", "data.see", "data.incident", "audit.see"] }
];

/** The role's name for an admin account's `job`. */
export const roleName = (job: string | null | undefined) => job || ADMIN_ROLE;

/** What a role may do: `saved` is the list an Admin saved for it, if any. */
export function accessOf(job: string | null | undefined, saved?: readonly string[] | null): TeamAccess {
  if (roleName(job) === ADMIN_ROLE) return "all";
  return wholeAccess(saved ?? READY_ROLES.find((r) => r.name === job)?.access ?? []);
}

/** The permission each team action needs. Anything not here needs an Admin: the team, its roles and VyapaarMate's own payment and WhatsApp keys. */
const NEEDS = new Map<string, Permission>(Object.entries({
  "ticket.reply": "support.reply",
  "ticket.status": "support.reply",
  "case.ack": "support.reply",
  "case.link": "support.reply",
  "case.assign": "support.assign",
  "ticket.notice": "support.assign",
  "item.hide": "support.listings",
  "item.unhide": "support.listings",
  "report.close": "support.listings",
  "shop.review": "shops.review",
  "shop.change": "shops.review",
  "shop.update": "shops.update",
  "shop.suspend": "shops.suspend",
  "shop.unsuspend": "shops.suspend",
  "coupon.add": "billing.coupons",
  "coupon.active": "billing.coupons",
  "incident.start": "data.incident",
  "incident.step": "data.incident",
  "incident.note": "data.incident",
  "incident.close": "data.incident",
  "switch.set": "settings.pause",
  // Outside sync
  "billing.record": "billing.record",
  "billing.reject": "billing.record",
  "billing.grant": "billing.refund",
  "billing.refund": "billing.refund",
  "fees.adjust": "billing.refund",
  "prereg.contacted": "prereg.contact",
  "prereg.remove": "prereg.manage",
  "prereg.export": "prereg.manage",
  "ops.issue": "system.fix",
  "platform.company": "settings.company",
  "platform.prices": "settings.prices",
  "platform.apps": "settings.apps",
  "platform.notice": "settings.apps",
  "platform.look": "settings.look",
  "platform.launch": "settings.launch"
} satisfies Record<string, Permission>));
/** A team note can be about a ticket or a shop, so either job may write one. */
const NOTE: readonly Permission[] = ["support.reply", "shops.review", "shops.suspend"];

/** Whether this access covers an action, or a permission by its own name. */
export function teamCan(access: TeamAccess, action: string) {
  if (access === "all") return true;
  if (action === "note.add") return NOTE.some((p) => access.includes(p));
  return access.includes(NEEDS.get(action) ?? (action as Permission));
}

/** Whether this access covers any of these. */
export const teamCanAny = (access: TeamAccess, ...any: Permission[]) => any.some((p) => teamCan(access, p));

/** The console's pages and what each needs (all of them). A page not here is for everyone on the team. */
const PAGES: readonly (readonly [path: string, ...needs: Permission[]])[] = [
  ["/admin/pre-registrations", "prereg.see"],
  ["/admin/approvals", "shops.review"],
  ["/admin/shops", "shops.see"],
  ["/admin/orders", "orders.see"],
  ["/admin/payments", "orders.see"],
  ["/admin/plans", "billing.see"],
  ["/admin/coupons", "billing.see"],
  ["/admin/support", "support.see"],
  ["/admin/complaints", "support.see"],
  ["/admin/listing-reports", "support.see"],
  ["/admin/retention", "data.see"],
  ["/admin/breach", "data.see"],
  ["/admin/pilot", "shops.see", "orders.see"],
  ["/admin/templates", "system.see"],
  ["/admin/health", "system.see"],
  ["/admin/ai", "system.see"],
  ["/admin/audit", "audit.see"],
  ["/admin/festivals", "settings.see"],
  ["/admin/settings", "settings.see"]
];

/** Whether this access opens a page of the console, by its address. */
export function pageOpens(access: TeamAccess, href: string) {
  const path = href.split(/[?#]/)[0];
  const page = PAGES.find(([p]) => path === p || path.startsWith(`${p}/`));
  return !page || page.slice(1).every((p) => teamCan(access, p));
}

export function teamRefusal(action: string) {
  return NEEDS.has(action) || action === "note.add" || PERMISSIONS.includes(action as Permission)
    ? "Your role on the VyapaarMate team doesn't include this. An Admin can add it"
    : "Only an Admin on the VyapaarMate team can do this";
}

/** A role's access in one line: "Support (answer, assign), Shops (see only)". */
export function accessLine(access: TeamAccess) {
  if (access === "all") return "Everything, with the team, its roles and payment keys";
  const parts = ACCESS_AREAS.flatMap((area) => {
    const permits = (area.permits as readonly Permit[]).filter((p) => access.includes(p.key as Permission));
    if (!permits.length) return [];
    const does = permits.map((p) => p.short).filter(Boolean);
    return [area.permits.length === 1 ? area.name : `${area.name} (${does.length ? does.join(", ") : "see only"})`];
  });
  return parts.join(", ") || "Nothing yet";
}

/** A role, as Team and access shows it (GET /api/v2/admin/team). */
export interface TeamRole {
  name: string;
  team: string;
  access: TeamAccess;
  /** One of the ready-made roles, which stays; a role the team added can be removed. */
  ready: boolean;
  /** Who changed what it may do last, and when. Null while it is as it came. */
  changed: { at: number; by: string } | null;
}

/** Teammates are invited with their work email at this domain. */
export const TEAM_EMAIL_DOMAIN = "pshrinnovex.in";
export const teamEmailPattern = /^[a-z0-9._%+-]+@pshrinnovex\.in$/;

/** Someone on the team, as Team and access shows them (GET /api/v2/admin/team). */
export interface Teammate {
  id: string;
  name: string;
  email: string;
  role: string;
  team: string;
  /** Whether tickets can be given to them. */
  answers: boolean;
  languages: string;
  /** "invited" until they choose a password. */
  state: "active" | "invited";
  lastSeen: number | null;
  you: boolean;
}

export type AuditKind = "shop" | "approval" | "ticket" | "coupon" | "team" | "sign-in" | "listing" | "complaint" | "data" | "settings" | "incident" | "template" | "export" | "document" | "billing";

/** One line of the team's audit log (GET /api/v2/admin/audit). */
export interface AuditEntry {
  id: string;
  at: number;
  who: string;
  did: string;
  on: string;
  from: string;
  kind: AuditKind;
  shopId: string | null;
}
