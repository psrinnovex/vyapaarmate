import { SiteFooter, SiteHeader } from "@/features/shell/site-chrome";
import { CookieChoice } from "@/screens/site/parts/cookie-choice";
import { JsonLd, siteNodes } from "@/screens/site/parts/structured";
import "@/screens/site/site.css";

/** Website pages: the W01 header and footer around each page, and the W22 cookie choice on a first visit. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd nodes={siteNodes()} />
      <SiteHeader />
      {children}
      <SiteFooter />
      <CookieChoice />
    </>
  );
}
