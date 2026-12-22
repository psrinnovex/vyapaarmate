"use client";

import Link, { usePathname } from "@/ui/link";
import { useEffect, useRef, useState } from "react";
import { Icon, Sheet } from "@/ui/vm";
import { COMPANY, grievanceLine } from "@/features/company";
import { LangMenu, LangPicker, LangRow } from "@/features/i18n/picker";
import { StartLink, WhenOpen } from "@/features/launch-live";
import { usePlatform } from "@/features/platform-live";

const NAV = [
  { id: "day", label: "How it works" },
  { id: "sync", label: "Live sync" },
  { id: "shops", label: "Shops" },
  { id: "pricing", label: "Pricing" },
  { id: "questions", label: "Questions" }
];

/**
 * The website header from the W01 design. Stays at the top; gets its hairline once the page
 * scrolls, tucks away while reading down and comes back on the way up. On the home page the
 * section you are reading is marked in the menu.
 */
export function SiteHeader() {
  const path = usePathname();
  const home = path === "/";
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 8);
      const down = y > lastY.current + 4;
      const up = y < lastY.current - 4;
      if (down && y > 240) setHidden(true);
      if (up || y < 120) setHidden(false);
      lastY.current = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!home) return;
    const sections = NAV.map((n) => document.getElementById(n.id)).filter(Boolean) as HTMLElement[];
    if (!sections.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setCurrent(visible.target.id);
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0, 0.25, 0.5] }
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [home]);

  const href = (id: string) => (home ? `#${id}` : `/#${id}`);

  return (
    <header className="site-header vm" data-scrolled={scrolled} data-hidden={hidden && !open} style={{ viewTransitionName: "site-header" }}>
      <a href="#main" className="s-skip">
        Skip to content
      </a>
      <div style={{ maxWidth: 1240, margin: "0 auto", padding: "0 24px", height: 68, display: "flex", alignItems: "center", gap: 24 }} className="site-header-row">
        <Link href="/" aria-label="VyapaarMate home" className="site-brand" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", flexShrink: 0 }}>
          <img src="/brand/mark-on-light.webp" alt="" style={{ width: 36, height: 36, flexShrink: 0 }} />
          <span className="d site-word" translate="no" style={{ fontSize: 22, fontStretch: "110%", whiteSpace: "nowrap" }}>
            VyapaarMate
          </span>
        </Link>
        <nav aria-label="Main" className="site-nav-wide site-sections" style={{ marginLeft: "auto", display: "flex", gap: 4, fontSize: 15, fontWeight: 500 }}>
          {NAV.map((n) => (
            <a key={n.id} href={href(n.id)} aria-current={current === n.id ? "true" : undefined} style={{ padding: "8px 12px", textDecoration: "none", whiteSpace: "nowrap" }}>
              {n.label}
            </a>
          ))}
        </nav>
        <LangMenu className="site-nav-wide" />
        <WhenOpen>
          <SignInMenu className="site-nav-wide" />
        </WhenOpen>
        <StartLink className="btn signal sm site-demo" href="/demo">
          Try the demo
        </StartLink>
        <button type="button" className="site-nav-narrow" aria-label="Open menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} style={{ width: 44, height: 44, display: "none", alignItems: "center", justifyContent: "center", marginRight: -10, border: 0, background: "none", color: "inherit" }}>
          <Icon name="menu" size={24} />
        </button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} label="Menu">
        {/* On a phone the language sits first in the menu, each in its own script. */}
        <div style={{ marginBottom: 12 }}>
          <p className="muted" style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
            Language
          </p>
          <LangPicker compact />
        </div>
        <nav aria-label="Main" style={{ display: "grid", gap: 2 }}>
          {NAV.map((n) => (
            <a key={n.id} href={href(n.id)} onClick={() => setOpen(false)} className="d" style={{ fontSize: 24, padding: "12px 4px", textDecoration: "none", borderBottom: "1px solid #dfe3dc" }}>
              {n.label}
            </a>
          ))}
          <WhenOpen
            before={
              <div style={{ display: "grid", gap: 8, marginTop: 20 }}>
                <Link className="btn signal lg" href="/pre-register" onClick={() => setOpen(false)}>
                  Pre-register
                </Link>
                <Link className="btn out lg" href="/invited" onClick={() => setOpen(false)}>
                  Invited? Sign in
                </Link>
              </div>
            }
          >
            <Link href="/shops" onClick={() => setOpen(false)} className="d" style={{ fontSize: 24, padding: "12px 4px", textDecoration: "none" }}>
              Find a shop
            </Link>
            <p className="muted" style={{ fontSize: 13, fontWeight: 600, marginTop: 20 }}>
              Ordering from shops
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(132px, 1fr))", gap: 8, marginTop: 4 }}>
              <Link className="btn out lg" href="/signin" onClick={() => setOpen(false)}>
                Sign in
              </Link>
              <Link className="btn out lg" href="/signup" onClick={() => setOpen(false)}>
                Create account
              </Link>
            </div>
            <p className="muted" style={{ fontSize: 13, fontWeight: 600, marginTop: 20 }}>
              For shop owners and staff
            </p>
            <div style={{ display: "grid", gap: 8, marginTop: 4 }}>
              <Link className="btn signal lg" href="/join" onClick={() => setOpen(false)}>
                Register your shop
              </Link>
              <Link className="btn out lg" href="/console/sign-in" onClick={() => setOpen(false)}>
                Sign in to your shop
              </Link>
            </div>
          </WhenOpen>
        </nav>
      </Sheet>
      <style>{`
        .site-header .s-skip { position: absolute; left: 16px; top: -60px; z-index: 50; padding: 10px 14px; border-radius: 8px; background: #000; color: #fff; font-weight: 600; text-decoration: none; }
        .site-header .s-skip:focus { top: 12px; }
        .site-header .s-skip:not(:focus) { clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; padding: 0; }
        .site-header-row .btn { white-space: nowrap; flex-shrink: 0; }
        /* Laptops: the section links move into the menu so nothing wraps or runs off the edge. */
        @media (min-width: 900px) and (max-width: 1199px) {
          .site-header .site-sections { display: none !important; }
          .site-header .site-nav-narrow { display: flex !important; }
          .site-header-row > .lang-menu { margin-left: auto; }
          .site-header-row { gap: 12px !important; }
        }
        @media (max-width: 899px) {
          .site-header .site-nav-wide { display: none !important; }
          .site-header .site-nav-narrow { display: flex !important; }
          .site-header-row { height: 60px !important; padding: 0 16px !important; gap: 8px !important; }
          .site-header-row .site-demo { margin-left: auto; }
        }
        /* Small phones: the name stays whole beside the button. */
        @media (max-width: 389px) {
          .site-header-row { padding: 0 12px !important; gap: 6px !important; }
          .site-header-row .site-brand { gap: 6px !important; }
          .site-header-row .site-brand img { width: 28px !important; height: 28px !important; }
          .site-header-row .site-word { font-size: 18px !important; }
          .site-header-row .site-demo { padding: 0 10px; font-size: 14px; min-height: 36px; }
        }
        @media (max-width: 339px) {
          .site-header-row .site-word { font-size: 16px !important; }
        }
      `}</style>
    </header>
  );
}

const SIGN_IN = [
  { href: "/signin", name: "Customer account", note: "Your orders and bookings from every shop" },
  { href: "/console/sign-in", name: "Shop owner or staff", note: "The VyapaarMate Business counter" }
];

/** Sign in on wide screens: customers and shops have separate accounts, so the button asks which. */
function SignInMenu({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    box.current?.querySelector<HTMLAnchorElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(box.current?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLAnchorElement);
    items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };

  return (
    <div ref={box} className={`sign-menu${className ? ` ${className}` : ""}`}>
      <button ref={button} type="button" className="btn ghost sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Sign in
        <Icon name="back" size={16} className="sign-caret" style={{ transform: open ? "rotate(90deg)" : "rotate(-90deg)" }} />
      </button>
      {open && (
        <div className="lang-pop sign-pop" role="menu" aria-label="Sign in as" onKeyDown={move}>
          {SIGN_IN.map((s) => (
            <Link key={s.href} href={s.href} role="menuitem" onClick={() => setOpen(false)}>
              <span className="sign-name">{s.name}</span>
              <span className="sign-note">{s.note}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const FOOTER = [
  { title: "Product", links: [["Live demo", "/demo"], ["Find a shop", "/shops"], ["Pricing", "/pricing"], ["Install the apps", "/install"]] },
  { title: "Company", links: [["About", "/about"], ["Contact", "/contact"], ["Help", "/help"], ["Our technology", "/technology"], ["For partners", "/partners"], ["How our AI works", "/ai"]] },
  { title: "Legal", links: [["Privacy", "/privacy"], ["Terms", "/terms"], ["Refunds", "/refunds"], ["Complaints", "/complaints"], ["Delete your account", "/delete-account"], ["Accessibility", "/accessibility"]] }
];

/** The first column before launch, when the product's own pages are closed (features/launch.ts). */
const BEFORE_LAUNCH = [["Pre-register", "/pre-register"], ["Pricing", "/pricing"], ["Invited? Sign in", "/invited"]];

/** The website footer from the W01 design. */
export function SiteFooter() {
  const { open } = usePlatform().launch;
  return (
    <footer className="vm" style={{ borderTop: "1px solid #dfe3dc" }}>
      <div style={{ maxWidth: 1240, margin: "0 auto", padding: "56px 24px", display: "flex", flexWrap: "wrap", gap: 40, fontSize: 15 }}>
        <div style={{ flex: "1 1 280px", display: "grid", gap: 12, alignContent: "start" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }} translate="no">
            <img src="/brand/mark-on-light.webp" alt="" style={{ width: 32, height: 32 }} />
            <b className="d" style={{ fontSize: 20 }}>
              VyapaarMate
            </b>
          </span>
          <p className="muted">
            <span translate="no">PSHR INNOVEX PRIVATE LIMITED</span>
            {(COMPANY.office || COMPANY.cin) && (
              <>
                <br />
                {[COMPANY.office, COMPANY.cin && `CIN ${COMPANY.cin}`].filter(Boolean).join(", ")}
              </>
            )}
            {grievanceLine(false) && (
              <>
                <br />
                Grievance officer: {grievanceLine(false)}
              </>
            )}
          </p>
        </div>
        {FOOTER.map((col) => (
          <div key={col.title} style={{ flex: "1 1 160px", display: "grid", gap: 8, alignContent: "start" }}>
            <b>{col.title}</b>
            {(open || col.title !== "Product" ? col.links : BEFORE_LAUNCH).map(([label, to]) => (
              <Link key={to} href={to}>
                {label}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div style={{ maxWidth: 1240, margin: "0 auto", padding: "0 24px 40px" }}>
        <div style={{ borderTop: "1px solid #dfe3dc", paddingTop: 20 }}>
          <LangRow />
        </div>
      </div>
    </footer>
  );
}
