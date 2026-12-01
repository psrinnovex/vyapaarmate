import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/features/shell/site-chrome";
import NotFound from "@/screens/site/W24-not-found";
import "@/screens/site/site.css";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** W24: any address that doesn't exist. */
export default function NotFoundPage() {
  return (
    <>
      <SiteHeader />
      <NotFound />
      <SiteFooter />
    </>
  );
}
