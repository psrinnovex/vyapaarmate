import Link from "@/ui/link";
import { ViewTransition, type CSSProperties, type ReactNode } from "react";
import { Icon } from "./icon";

/**
 * Every page sits in one of these so navigation animates: forward links slide left, back links
 * slide right (Link transitionTypes "nav-forward" / "nav-back"), anything else crossfades.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-fade" }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-fade" }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

/** Design padding was drawn under a phone status bar; on the web the top 28px of it goes. */
function webPad(pad: string | undefined, area: string) {
  const parts = (pad ?? "48px 20px 0").split(/\s+/);
  const top = parseInt(parts[0], 10) || 0;
  const trimmed = Math.max(area === "console" ? 4 : 16, top - 28);
  parts[0] = `${trimmed}px`;
  return parts.join(" ");
}

/**
 * A phone-sized design on the web: a centred column on customer pages, the content column in the
 * business console. Actions that the design pinned to the bottom ride in a dock that stays on
 * screen and moves up above the phone keyboard.
 *
 * `fill` (a chat): the screen is exactly the window's height and the page itself never scrolls.
 * Its head (marked data-head) and its dock stay put, and only the block marked data-scroll scrolls.
 */
export function PhoneScreen({
  area,
  night,
  bg,
  pad,
  style,
  bottom,
  tabs,
  fill,
  children
}: {
  area: string;
  night?: boolean;
  bg?: string;
  pad?: string;
  style?: CSSProperties;
  bottom?: ReactNode;
  tabs?: ReactNode;
  fill?: boolean;
  children: ReactNode;
}) {
  const own: CSSProperties = { ...style };
  if (own.padding) own.padding = webPad(String(own.padding), area);
  const screen = (
    <div className={`vm phone-screen${night ? " night" : ""}${fill ? " fill" : ""}`} style={{ ...(bg ? { background: bg } : null), ...own }} data-area={area}>
      <div className="phone-body" style={{ padding: own.padding ? undefined : webPad(pad, area) }}>
        {children}
      </div>
      {(bottom || tabs) && (
        <div className={`phone-dock${tabs ? " with-tabs" : ""}`}>
          {bottom}
          {tabs}
        </div>
      )}
    </div>
  );
  return <PageTransition>{area === "console" ? <div className="console-col">{screen}</div> : screen}</PageTransition>;
}

/** The working area of a console page; the side menu comes from the layout. */
export function ConsoleMain({ children, style, admin }: { children: ReactNode; style?: CSSProperties; admin?: boolean }) {
  const s: CSSProperties = { ...style };
  delete s.background;
  delete s.borderRadius;
  return (
    <PageTransition>
      <main id="main" className={`vm console-main${admin ? " admin" : ""}`} style={s}>
        {children}
      </main>
    </PageTransition>
  );
}

/** A website page between the shared header and footer. */
export function SitePage({ children }: { children: ReactNode }) {
  return (
    <PageTransition>
      <main id="main" className="vm site-page">
        {children}
      </main>
    </PageTransition>
  );
}

/** A full-screen design (kitchen screen, waiting-room TV, sign-in pages). */
export function Screen({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}

/** Two designs for one page: `wide` from 900px, `narrow` below. */
export function Responsive({ wide, narrow }: { wide: ReactNode; narrow: ReactNode }) {
  return (
    <>
      <div className="only-wide">{wide}</div>
      <div className="only-narrow">{narrow}</div>
    </>
  );
}

const CUSTOMER_TABS = [
  { key: "shops", icon: "store", label: "Shops", href: "/shops" },
  { key: "orders", icon: "orders", label: "Orders", href: "/me/orders" },
  { key: "account", icon: "user", label: "Account", href: "/me" }
] as const;

/** The customer tab bar on the web. Search and Scan live in the phone app. */
export function CustomerTabs({ active }: { active: "shops" | "orders" | "account" }) {
  return (
    <nav className="tabbar" aria-label="Your account" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
      {CUSTOMER_TABS.map((t) => (
        <Link key={t.key} href={t.href} className={`tab${t.key === active ? " on" : ""}`} aria-current={t.key === active ? "page" : undefined}>
          <Icon name={t.icon} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
