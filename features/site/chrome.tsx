"use client";

import Link from "next/link";
import { clsx } from "clsx";
import { Menu } from "lucide-react";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/ui/button";
import { Logo } from "@/ui/brand";
import { Sheet } from "@/ui/sheet";

const nav = [
  { href: "/#day", label: "How it works" },
  { href: "/#sync", label: "Live sync" },
  { href: "/#shops", label: "Shops" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#questions", label: "Questions" }
];

export function SiteHeader({ solid }: { solid?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={clsx("sticky top-0 z-40 bg-paper/95 backdrop-blur-sm transition-[border-color] duration-200", scrolled || solid ? "border-b border-rule" : "border-b border-transparent")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label="VyapaarMate home" className="shrink-0 rounded-control">
          <Logo />
        </Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 lg:flex">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-control px-3 py-2 text-[15px] font-medium text-ink hover:bg-counter">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-2">
          <ButtonLink href="/login" tone="ghost" size="sm" className="hidden sm:inline-flex">
            Sign in
          </ButtonLink>
          <ButtonLink href="/dashboard" tone="signal" size="sm">
            Try the demo
          </ButtonLink>
          <button type="button" onClick={() => setOpen(true)} className="inline-flex size-11 cursor-pointer items-center justify-center rounded-control hover:bg-counter lg:hidden" aria-label="Open menu">
            <Menu className="size-6" />
          </button>
        </div>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu">
        <nav aria-label="Main" className="grid gap-1">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="rounded-control px-3 py-3 font-display text-[22px] font-semibold [font-stretch:106%] hover:bg-counter">
              {item.label}
            </Link>
          ))}
          <Link href="/businesses" onClick={() => setOpen(false)} className="rounded-control px-3 py-3 font-display text-[22px] font-semibold [font-stretch:106%] hover:bg-counter">
            Find a shop
          </Link>
          <div className="mt-4 grid gap-2">
            <ButtonLink href="/register" tone="ink" size="lg" onClick={() => setOpen(false)}>
              Register your shop
            </ButtonLink>
            <ButtonLink href="/login" tone="outline" size="lg" onClick={() => setOpen(false)}>
              Sign in
            </ButtonLink>
          </div>
        </nav>
      </Sheet>
    </header>
  );
}

const footer = [
  {
    title: "Product",
    links: [
      ["/dashboard", "Live demo"],
      ["/demo", "Sync lab"],
      ["/businesses", "Find a shop"],
      ["/pricing", "Pricing"],
      ["/install", "Install the app"]
    ]
  },
  {
    title: "Company",
    links: [
      ["/contact", "Contact"],
      ["/support", "Help and support"],
      ["/technology-innovation", "Our technology"],
      ["/grant-readiness", "For partners"]
    ]
  },
  {
    title: "Legal",
    links: [
      ["/privacy", "Privacy policy"],
      ["/terms", "Terms of service"],
      ["/account-deletion", "Delete your account"]
    ]
  }
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-rule bg-paper">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.3fr_repeat(3,1fr)]">
        <div className="grid content-start gap-4">
          <Logo />
          <p className="max-w-xs text-[15px] text-smoke">Orders, UPI payments and WhatsApp updates for local shops, live on every screen.</p>
          <p className="text-[14px] text-smoke">
            PSHR INNOVEX PRIVATE LIMITED
            <br />
            Made in India
          </p>
        </div>
        {footer.map((group) => (
          <nav key={group.title} aria-label={group.title} className="grid content-start gap-2">
            <p className="font-display text-[17px] font-bold [font-stretch:106%]">{group.title}</p>
            {group.links.map(([href, label]) => (
              <Link key={href} href={href} className="w-fit rounded-[4px] py-1 text-[15px] text-ink underline-offset-4 hover:underline">
                {label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="border-t border-rule">
        <p className="mx-auto max-w-[1240px] px-4 py-5 text-[14px] text-smoke sm:px-6">© {new Date().getFullYear()} PSHR INNOVEX PRIVATE LIMITED. VyapaarMate is a product of PSHR INNOVEX.</p>
      </div>
    </footer>
  );
}
