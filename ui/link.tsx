"use client";

import NextLink from "next/link";
import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";
import { forwardRef, useMemo, type ComponentProps } from "react";
import { demoDocument, realPath, routeFor } from "@/features/sync/demo-scope";

/**
 * next/link, next/navigation's useRouter and usePathname, kept inside the demo or the real site
 * (features/sync/demo-scope.ts). Screens import these instead of Next's own: on a demo page a link
 * to /console/orders opens /demo/console/orders, and a link that crosses between the demo and the
 * real site loads as a fresh page, so neither ever runs on the other's data.
 */

type LinkProps = ComponentProps<typeof NextLink>;

const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ href, prefetch, replace, scroll, transitionTypes, onNavigate, ...rest }, ref) {
  const raw = typeof href === "string" ? href : hrefOf(href);
  const to = routeFor(raw);
  if (to.reload) return <a ref={ref} href={to.href} {...(rest as ComponentProps<"a">)} />;
  return <NextLink ref={ref} href={to.href} prefetch={prefetch} replace={replace} scroll={scroll} transitionTypes={transitionTypes} onNavigate={onNavigate} {...rest} />;
});

export default Link;

function hrefOf(url: Exclude<LinkProps["href"], string>) {
  const path = url.pathname ?? "";
  const query = typeof url.query === "string" ? url.query : url.query ? new URLSearchParams(Object.entries(url.query).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, String(x)]) : v == null ? [] : [[k, String(v)]]))).toString() : "";
  const search = url.search ?? (query ? `?${query}` : "");
  return `${path}${search}${url.hash ? (url.hash.startsWith("#") ? url.hash : `#${url.hash}`) : ""}`;
}

/** Next's router, with push and replace kept inside the demo or the real site */
export function useRouter(): ReturnType<typeof useNextRouter> {
  const router = useNextRouter();
  return useMemo(() => {
    const go = (how: "push" | "replace") => (href: string, options?: Parameters<typeof router.push>[1]) => {
      const to = routeFor(href);
      if (to.reload) window.location[how === "push" ? "assign" : "replace"](to.href);
      else router[how](to.href, options);
    };
    return {
      ...router,
      push: go("push"),
      replace: go("replace"),
      prefetch: (href: string, options?: Parameters<typeof router.prefetch>[1]) => {
        const to = routeFor(href);
        if (!to.reload) router.prefetch(to.href, options);
      }
    };
  }, [router]);
}

/** The current page's address; on a demo page, the real page it copies (/demo/console reads /console) */
export function usePathname() {
  const path = useNextPathname();
  return demoDocument ? realPath(path) : path;
}
