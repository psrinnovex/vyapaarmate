"use client";

import Link, { demoStop, usePathname, useRouter } from "@/ui/link";
import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { LangSelect } from "@/features/i18n/picker";
import { Act, ConsoleMain, Icon, Sheet, ShopMark, ShortcutHelp, useShortcuts, type IconName } from "@/ui/vm";
import { signOut, useAccount } from "@/features/sync/account";
import { SIGN_OUT_NOTE } from "@/features/sync/demo-scope";
import { BUSINESS } from "@/features/sync/business";
import { SyncProvider, useSnapshot } from "@/features/sync/react";
import { ownerKey, syncMode } from "@/features/sync/runtime";
import { pageOpens, roleName } from "@/features/team";
import { useLogoOf } from "@/screens/console/parts/settings-store";

type Item = {
  key: string;
  icon: IconName;
  label: string;
  href: string;
  match: string[];
  keys?: string;
  /** The pages inside it, listed under it while one of them is open. */
  sub?: { label: string; href: string }[];
};

const SHOP_ITEMS: Item[] = [
  { key: "counter", icon: "store", label: "Counter", href: "/console", match: ["/console$", "/console/close-day", "/console/notifications", "/console/tips", "/console/help"], keys: "g c" },
  { key: "bill", icon: "plus", label: "New bill", href: "/console/bill", match: ["/console/bill"], keys: "g n" },
  { key: "orders", icon: "orders", label: "Orders", href: "/console/orders", match: ["/console/orders"], keys: "g o" },
  { key: "bookings", icon: "calendar", label: "Bookings", href: "/console/bookings", match: ["/console/bookings", "/console/staff/hours", "/console/my-bookings", "/console/reception", "/console/doctors"], keys: "g b" },
  { key: "menu", icon: "menu", label: "Menu and stock", href: "/console/menu", match: ["/console/menu"], keys: "g m" },
  { key: "money", icon: "money", label: "Money", href: "/console/money", match: ["/console/money"], keys: "g p" },
  { key: "bills", icon: "doc", label: "Bills and invoices", href: "/console/bills", match: ["/console/bills"] },
  { key: "customers", icon: "users", label: "Customers", href: "/console/customers", match: ["/console/customers"], keys: "g u" },
  { key: "offers", icon: "chat", label: "Offers and WhatsApp", href: "/console/campaigns", match: ["/console/campaigns", "/console/offers"] },
  { key: "insights", icon: "star", label: "Insights", href: "/console/insights", match: ["/console/insights", "/console/mitra"], keys: "g i" },
  { key: "reports", icon: "chart", label: "Reports", href: "/console/reports", match: ["/console/reports"], keys: "g r" },
  { key: "share", icon: "qr", label: "QR and share kit", href: "/console/qr", match: ["/console/qr"] },
  { key: "settings", icon: "settings", label: "Settings", href: "/console/more", match: ["/console/settings", "/console/staff$", "/console/more", "/console/businesses"], keys: "g s" }
];

const shopItems = (books: boolean) => (books ? SHOP_ITEMS : SHOP_ITEMS.filter((it) => it.key !== "bookings"));

const ADMIN_ITEMS: Item[] = [
  { key: "overview", icon: "chart", label: "Overview", href: "/admin", match: ["/admin$"], keys: "g h" },
  { key: "prereg", icon: "flag", label: "Pre-registrations", href: "/admin/pre-registrations", match: ["/admin/pre-registrations"] },
  { key: "approvals", icon: "shield", label: "Approvals", href: "/admin/approvals", match: ["/admin/approvals"], keys: "g a" },
  { key: "shops", icon: "store", label: "Shops", href: "/admin/shops", match: ["/admin/shops"], keys: "g s" },
  { key: "orders", icon: "orders", label: "Orders lookup", href: "/admin/orders", match: ["/admin/orders"], keys: "g o" },
  { key: "payments", icon: "money", label: "Payments", href: "/admin/payments", match: ["/admin/payments"], keys: "g p" },
  { key: "plans", icon: "doc", label: "Plans and invoices", href: "/admin/plans", match: ["/admin/plans", "/admin/coupons"], sub: [{ label: "Plans and payments", href: "/admin/plans" }, { label: "Coupons", href: "/admin/coupons" }] },
  { key: "support", icon: "chat", label: "Support inbox", href: "/admin/support", match: ["/admin/support"], keys: "g t" },
  { key: "legal", icon: "bell", label: "Complaints and data", href: "/admin/complaints", match: ["/admin/complaints", "/admin/listing-reports", "/admin/retention", "/admin/breach"], sub: [{ label: "Complaints", href: "/admin/complaints" }, { label: "Listing reports", href: "/admin/listing-reports" }, { label: "Deletions", href: "/admin/retention" }, { label: "Breach response", href: "/admin/breach" }] },
  { key: "pilot", icon: "users", label: "Pilot programme", href: "/admin/pilot", match: ["/admin/pilot"] },
  { key: "templates", icon: "mail", label: "WhatsApp templates", href: "/admin/templates", match: ["/admin/templates"] },
  { key: "health", icon: "pulse", label: "System health", href: "/admin/health", match: ["/admin/health"] },
  { key: "ai", icon: "star", label: "AI engine", href: "/admin/ai", match: ["/admin/ai"] },
  { key: "audit", icon: "refresh", label: "Audit log", href: "/admin/audit", match: ["/admin/audit"] },
  { key: "team", icon: "user", label: "Team and access", href: "/admin/team", match: ["/admin/team"] },
  { key: "festivals", icon: "calendar", label: "Icon and festivals", href: "/admin/festivals", match: ["/admin/festivals"] },
  { key: "settings", icon: "settings", label: "Settings", href: "/admin/settings", match: ["/admin/settings"] }
];

const SHOP_TABS: { icon: IconName; label: string; href: string; key: string }[] = [
  { key: "counter", icon: "store", label: "Counter", href: "/console" },
  { key: "orders", icon: "orders", label: "Orders", href: "/console/orders" },
  { key: "menu", icon: "menu", label: "Menu", href: "/console/menu" },
  { key: "money", icon: "money", label: "Money", href: "/console/money" },
  { key: "more", icon: "more", label: "More", href: "/console/more" }
];

function activeKey(items: Item[], path: string) {
  let best: { key: string; len: number } | null = null;
  for (const item of items) {
    for (const m of item.match) {
      const exact = m.endsWith("$");
      const base = exact ? m.slice(0, -1) : m;
      const hit = exact ? path === base : path === base || path.startsWith(`${base}/`);
      if (hit && (!best || base.length > best.len)) best = { key: item.key, len: base.length };
    }
  }
  return best?.key ?? null;
}

function SideLinks({ items, active, admin, onPick }: { items: Item[]; active: string | null; admin?: boolean; onPick?: () => void }) {
  const path = usePathname();
  return (
    <>
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Fragment key={it.key}>
            <Link
              href={it.href}
              onClick={onPick}
              className={on ? "on" : ""}
              aria-current={on ? "page" : undefined}
              title={it.keys ? `Shortcut: ${it.keys}` : undefined}
              style={admin ? { color: "#fff", ...(on ? { background: "#262d25", boxShadow: "none" } : null) } : undefined}
            >
              <Icon name={it.icon} size={20} />
              {it.label}
            </Link>
            {on && it.sub?.map((s) => {
              const here = path === s.href || path.startsWith(`${s.href}/`);
              return (
                <Link key={s.href} href={s.href} onClick={onPick} aria-current={here ? "page" : undefined} style={{ paddingLeft: 42, fontSize: 14, fontWeight: here ? 600 : 400, ...(admin ? { color: here ? "#fff" : "#a6ada3" } : null) }}>
                  {s.label}
                </Link>
              );
            })}
          </Fragment>
        );
      })}
    </>
  );
}

function useNavShortcuts(items: Item[], search = true) {
  const router = useRouter();
  const map = useMemo(() => {
    const m: Record<string, () => void> = {};
    for (const it of items) if (it.keys) m[it.keys] = () => router.push(it.href);
    if (search)
      m["/"] = () => {
        const field = document.querySelector<HTMLInputElement>(
          ".console-main input[type=search], .phone-screen input[type=search], .console-main .inp input, .phone-screen .inp input"
        );
        field?.focus();
      };
    return m;
  }, [items, router, search]);
  useShortcuts(map);
}

interface Who {
  name: string;
  local: string;
  script: string | null;
  person: string;
  /** The shop's logo and front photo, shown beside its name. */
  logo: string | null;
  cover: string | null;
  /** Salons and clinics take bookings; other shops don't see Bookings in the menu. */
  books: boolean;
}
const DEMO_PERSON = "Venkata Ramana, owner";

function LiveWho({ children }: { children: (who: Who) => ReactNode }) {
  const { account } = useAccount();
  const remote = syncMode() === "remote";
  // In the demo a logo picked in Shop profile stays on this device, so the header reads it there.
  const shop = useLogoOf(useSnapshot().world.shops[BUSINESS], remote);
  const person = remote ? (account ? `${account.name}, ${account.role === "owner" ? "owner" : "staff"}` : "") : DEMO_PERSON;
  const books = shop?.kind === "salon" || shop?.kind === "clinic";
  return <>{children({ name: shop?.name ?? "", local: shop?.local ?? "", script: shop?.script ?? null, person, logo: shop?.logo ?? null, cover: shop?.cover ?? null, books })}</>;
}

/** The signed-in business and person (the demo's sample business before sign-in). */
function WhoIs({ children }: { children: (who: Who) => ReactNode }) {
  return (
    <SyncProvider device={ownerKey(BUSINESS)}>
      <LiveWho>{children}</LiveWho>
    </SyncProvider>
  );
}

/** The business console: side menu from the B-console designs, a top bar and tabs on phones. */
export function ConsoleShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const active = activeKey(SHOP_ITEMS, path);
  const [open, setOpen] = useState(false);
  useNavShortcuts(SHOP_ITEMS);
  const tab = path === "/console" || active === "bill" ? "counter" : SHOP_TABS.find((t) => t.href !== "/console" && path.startsWith(t.href))?.key ?? (active === "settings" ? "more" : null);
  // The counter and More set the shop's sign just under the top bar, so the bar leaves it out there.
  const signBelow = path === "/console" || path === "/console/more";
  return (
    <div className="console-shell vm">
      <aside className="side console-side" aria-label="Console" style={{ viewTransitionName: "console-side" }}>
        <WhoIs>
          {(who) => (
            <div style={{ margin: "0 0 14px 4px", minWidth: 0, visibility: who.name ? undefined : "hidden" }}>
              <ShopMark shop={who} size={15} logo={48} cover monogram />
            </div>
          )}
        </WhoIs>
        <WhoIs>{(who) => <SideLinks items={shopItems(who.books)} active={active} />}</WhoIs>
        <div style={{ marginTop: "auto", background: "#fff", borderRadius: 12, padding: 12, fontSize: 14 }}>
          <p className="muted" style={{ fontSize: 12 }}>
            Signed in
          </p>
          <WhoIs>{(who) => <p style={{ fontWeight: 600 }}>{who.person}</p>}</WhoIs>
          <Link href="/console/businesses" style={{ display: "inline-block", marginTop: 6, padding: 0, fontWeight: 600 }}>
            Your businesses
          </Link>
          <LangSelect style={{ marginTop: 10 }} />
        </div>
      </aside>
      <div className="console-top" style={{ viewTransitionName: "console-top" }}>
        <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name="menu" size={24} />
        </button>
        {!signBelow && (
          <WhoIs>
            {(who) => (
              <Link href="/console/settings" aria-label={`${who.name || "Your business"}, shop profile`} className="console-who" style={{ visibility: who.name ? undefined : "hidden" }}>
                <ShopMark shop={who} size={15} logo={36} cover monogram oneLine />
              </Link>
            )}
          </WhoIs>
        )}
        <Link href="/console/notifications" aria-label="Notifications" style={{ marginLeft: "auto", width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: "inherit" }}>
          <Icon name="bell" />
        </Link>
      </div>
      {children}
      <nav className="console-bottom tabbar" aria-label="Business app" style={{ position: "fixed" }}>
        {SHOP_TABS.map((t) => (
          <Link key={t.key} href={t.href} className={`tab${t.key === tab ? " on" : ""}`} aria-current={t.key === tab ? "page" : undefined}>
            <Icon name={t.icon} />
            {t.label}
          </Link>
        ))}
      </nav>
      <Sheet open={open} onClose={() => setOpen(false)} label="Console menu">
        <nav className="side" style={{ display: "grid", gap: 2 }} aria-label="Console">
          <WhoIs>{(who) => <SideLinks items={shopItems(who.books)} active={active} onPick={() => setOpen(false)} />}</WhoIs>
        </nav>
      </Sheet>
      <ShortcutHelp
        items={[
          ["g c", "Go to the counter"],
          ["g n", "Make a new bill"],
          ["g o", "Go to orders"],
          ["g b", "Go to bookings"],
          ["g m", "Go to menu and stock"],
          ["g p", "Go to money"],
          ["g u", "Go to customers"],
          ["g i", "Go to insights"],
          ["g r", "Go to reports"],
          ["g s", "Go to settings"],
          ["/", "Search on this page"],
          ["j k", "Move down or up a list (or the arrow keys)"],
          ["Enter", "Open the highlighted row"],
          ["a", "Accept the newest order (counter)"],
          ["r", "Mark the highlighted order ready (counter)"],
          ["d", "Hand over the highlighted order (counter)"],
          ["Alt ↑ ↓", "Move a menu section"],
          ["Esc", "Close a sheet or leave a field"],
          ["?", "Show these shortcuts"]
        ]}
      />
    </div>
  );
}

/** Ends the admin's session on this computer and replaces the page with sign-in, so Back can't open the console */
function AdminSignOut({ style, icon }: { style?: CSSProperties; icon?: boolean }) {
  const router = useRouter();
  return (
    <Act
      style={style}
      onClick={async () => {
        if (demoStop(SIGN_OUT_NOTE)) return;
        if (syncMode() === "remote") await signOut();
        router.replace("/admin/sign-in", { transitionTypes: ["nav-forward"] });
      }}
    >
      {icon && <Icon name="logout" size={20} />}
      Sign out
    </Act>
  );
}

const ADMIN_KEYS: [keys: string, does: string, href: string][] = [
  ["g h", "Go to the overview", "/admin"],
  ["g a", "Go to approvals", "/admin/approvals"],
  ["g s", "Go to shops", "/admin/shops"],
  ["g o", "Go to orders lookup", "/admin/orders"],
  ["g p", "Go to payments", "/admin/payments"],
  ["g t", "Go to the support inbox", "/admin/support"]
];

/** A page the teammate's role doesn't open, reached by its address. The server sends nothing for it either. */
function NotInRole({ role }: { role: string }) {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <h1 className="d" style={{ fontSize: 32 }}>Not in your role</h1>
      <p className="muted" style={{ fontSize: 15, marginTop: 8 }}>{role} doesn&apos;t open this page. An Admin can add it on Team and access.</p>
      <Link className="btn out sm" style={{ marginTop: 16 }} href="/admin" transitionTypes={["nav-back"]}>Go to the overview</Link>
    </ConsoleMain>
  );
}

/** The VyapaarMate team console, on the night stage. Each teammate sees the pages their role opens (features/team.ts). */
export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const active = activeKey(ADMIN_ITEMS, path);
  const [open, setOpen] = useState(false);
  const { account } = useAccount();
  const access = useMemo(() => account?.access ?? [], [account]);
  const items = useMemo(
    () =>
      ADMIN_ITEMS.flatMap((it) => {
        if (!it.sub) return pageOpens(access, it.href) ? [it] : [];
        const sub = it.sub.filter((s) => pageOpens(access, s.href));
        return sub.length ? [{ ...it, sub, href: sub[0].href }] : [];
      }),
    [access]
  );
  useNavShortcuts(items);
  return (
    <div className="console-shell admin vm">
      <aside className="side night console-side" aria-label="Team console" style={{ viewTransitionName: "console-side" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 16px 6px" }}>
          <img src="/brand/mark-on-dark.webp" alt="" style={{ width: 30, height: 30 }} />
          <span className="d" style={{ fontSize: 18, color: "#fff" }}>
            VyapaarMate team
          </span>
        </span>
        <SideLinks items={items} active={active} admin />
        <div style={{ marginTop: "auto", background: "#111611", borderRadius: 12, padding: 12, fontSize: 14, color: "#fff" }}>
          <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#a6ada3" }}>
            Signed in, two-step on
            <AdminSignOut style={{ padding: "4px 0", margin: "-4px 0", fontSize: 13, fontWeight: 600, color: "#fff", textDecoration: "underline" }} />
          </p>
          <p style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{account ? `${account.name || account.email}, ${roleName(account.job)}` : ""}</p>
          <LangSelect style={{ marginTop: 10, color: "#000" }} />
        </div>
      </aside>
      <div className="console-top" style={{ viewTransitionName: "console-top" }}>
        <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>
          <Icon name="menu" size={24} />
        </button>
        <span className="d" style={{ fontSize: 18 }}>
          VyapaarMate team
        </span>
      </div>
      {pageOpens(access, path) ? children : <NotInRole role={roleName(account?.job)} />}
      <Sheet open={open} onClose={() => setOpen(false)} label="Team console menu">
        <nav className="side" style={{ display: "grid", gap: 2 }} aria-label="Team console">
          <SideLinks items={items} active={active} onPick={() => setOpen(false)} />
          <AdminSignOut icon />
        </nav>
      </Sheet>
      <ShortcutHelp
        items={[
          ...ADMIN_KEYS.filter(([, , href]) => pageOpens(access, href)).map(([keys, does]): [string, string] => [keys, does]),
          ["/", "Search on this page"],
          ["j k", "Move down or up a list (or the arrow keys)"],
          ["Enter", "Open the highlighted row"],
          ["Esc", "Close a sheet or leave a field"],
          ["?", "Show these shortcuts"]
        ]}
      />
    </div>
  );
}
