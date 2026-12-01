"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Icon, Sheet, ShortcutHelp, useShortcuts, type IconName } from "@/ui/vm";

type Item = { key: string; icon: IconName; label: string; href: string; match: string[]; keys?: string };

const SHOP_ITEMS: Item[] = [
  { key: "counter", icon: "store", label: "Counter", href: "/console", match: ["/console$", "/console/close-day", "/console/notifications", "/console/tips", "/console/help"], keys: "g c" },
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
  { key: "settings", icon: "settings", label: "Settings", href: "/console/settings", match: ["/console/settings", "/console/staff$", "/console/more"], keys: "g s" }
];

const ADMIN_ITEMS: Item[] = [
  { key: "overview", icon: "chart", label: "Overview", href: "/admin", match: ["/admin$"], keys: "g h" },
  { key: "approvals", icon: "shield", label: "Approvals", href: "/admin/approvals", match: ["/admin/approvals"], keys: "g a" },
  { key: "shops", icon: "store", label: "Shops", href: "/admin/shops", match: ["/admin/shops"], keys: "g s" },
  { key: "orders", icon: "orders", label: "Orders lookup", href: "/admin/orders", match: ["/admin/orders"], keys: "g o" },
  { key: "payments", icon: "money", label: "Payments", href: "/admin/payments", match: ["/admin/payments"], keys: "g p" },
  { key: "plans", icon: "doc", label: "Plans and invoices", href: "/admin/plans", match: ["/admin/plans", "/admin/coupons"] },
  { key: "support", icon: "chat", label: "Support inbox", href: "/admin/support", match: ["/admin/support", "/admin/team"], keys: "g t" },
  { key: "legal", icon: "bell", label: "Complaints and data", href: "/admin/complaints", match: ["/admin/complaints", "/admin/listing-reports", "/admin/retention", "/admin/breach"] },
  { key: "pilot", icon: "users", label: "Pilot programme", href: "/admin/pilot", match: ["/admin/pilot"] },
  { key: "templates", icon: "mail", label: "WhatsApp templates", href: "/admin/templates", match: ["/admin/templates"] },
  { key: "health", icon: "pulse", label: "System health", href: "/admin/health", match: ["/admin/health"] },
  { key: "ai", icon: "star", label: "AI engine", href: "/admin/ai", match: ["/admin/ai"] },
  { key: "audit", icon: "refresh", label: "Audit log", href: "/admin/audit", match: ["/admin/audit"] },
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
  return (
    <>
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Link
            key={it.key}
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

/** The business console: side menu from the B-console designs, a top bar and tabs on phones. */
export function ConsoleShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const active = activeKey(SHOP_ITEMS, path);
  const [open, setOpen] = useState(false);
  useNavShortcuts(SHOP_ITEMS);
  const tab = path === "/console" ? "counter" : SHOP_TABS.find((t) => t.href !== "/console" && path.startsWith(t.href))?.key ?? (active === "settings" ? "more" : null);
  return (
    <div className="console-shell vm">
      <aside className="side console-side" aria-label="Console" style={{ viewTransitionName: "console-side" }}>
        <div className="board" style={{ margin: "0 0 14px 4px", width: "fit-content" }}>
          <span className="loc" style={{ fontSize: 15 }}>
            శ్రీ సాయి టిఫిన్స్
          </span>
          <span className="en" style={{ fontSize: 15 }}>
            Sri Sai Tiffins
          </span>
        </div>
        <SideLinks items={SHOP_ITEMS} active={active} />
        <div style={{ marginTop: "auto", background: "#fff", borderRadius: 12, padding: 12, fontSize: 14 }}>
          <p className="muted" style={{ fontSize: 12 }}>
            Signed in
          </p>
          <p style={{ fontWeight: 700 }}>Venkata Ramana, owner</p>
        </div>
      </aside>
      <div className="console-top" style={{ viewTransitionName: "console-top" }}>
        <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name="menu" size={24} />
        </button>
        <div className="board" style={{ padding: "5px 10px" }}>
          <span className="en" style={{ fontSize: 14 }}>
            Sri Sai Tiffins
          </span>
        </div>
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
          <SideLinks items={SHOP_ITEMS} active={active} onPick={() => setOpen(false)} />
        </nav>
      </Sheet>
      <ShortcutHelp
        items={[
          ["g c", "Go to the counter"],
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

/** The VyapaarMate team console, on the night stage. */
export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const active = activeKey(ADMIN_ITEMS, path);
  const [open, setOpen] = useState(false);
  useNavShortcuts(ADMIN_ITEMS);
  return (
    <div className="console-shell admin vm">
      <aside className="side night console-side" aria-label="Team console" style={{ viewTransitionName: "console-side" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 16px 6px" }}>
          <img src="/brand/mark-on-dark.webp" alt="" style={{ width: 30, height: 30 }} />
          <span className="d" style={{ fontSize: 18, color: "#fff" }}>
            VyapaarMate team
          </span>
        </span>
        <SideLinks items={ADMIN_ITEMS} active={active} admin />
        <div style={{ marginTop: "auto", background: "#111611", borderRadius: 12, padding: 12, fontSize: 14, color: "#fff" }}>
          <p style={{ fontSize: 12, color: "#a6ada3" }}>Signed in, two-step on</p>
          <p style={{ fontWeight: 700 }}>Admin, PSHR INNOVEX</p>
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
      {children}
      <Sheet open={open} onClose={() => setOpen(false)} label="Team console menu">
        <nav className="side" style={{ display: "grid", gap: 2 }} aria-label="Team console">
          <SideLinks items={ADMIN_ITEMS} active={active} onPick={() => setOpen(false)} />
        </nav>
      </Sheet>
      <ShortcutHelp
        items={[
          ["g h", "Go to the overview"],
          ["g a", "Go to approvals"],
          ["g s", "Go to shops"],
          ["g o", "Go to orders lookup"],
          ["g p", "Go to payments"],
          ["g t", "Go to the support inbox"],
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
