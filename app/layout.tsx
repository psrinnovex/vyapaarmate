import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { MarketingTags } from "@/components/marketing/marketing-tags";
import { RouteAwareSpeedInsights } from "@/components/marketing/route-aware-speed-insights";
import { createMetadata, getSearchVerification } from "@/lib/seo";
import { launchSingleCityRestricted } from "@/lib/launch-policy";
import { company, getSiteOrigin, siteConfig } from "@/lib/site";
import { KeyboardManager, TableFit, Toaster } from "@/ui/vm";
import { IssueWatch } from "@/features/ops/watch";
import { LangWatch } from "@/features/i18n/watch";
import { DemoBoundary } from "@/features/shell/demo-boundary";
import { PlatformProvider } from "@/features/platform-live";
import { platformForPage } from "@/server/platform-page";
import "./globals.css";
import "./vm.css";

// Type (all SIL OFL, bundled locally): Anek by Ek Type for headlines, numbers and bilingual
// signboards; Instrument Sans for reading text. Indian-script files are small signboard subsets
// and only download when those characters appear.
const anek = localFont({
  src: [{ path: "./fonts/AnekLatin-var.woff", weight: "100 800", style: "normal" }],
  variable: "--font-anek",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "75% 125%" }],
  adjustFontFallback: "Arial"
});

const instrument = localFont({
  src: [{ path: "./fonts/InstrumentSans-var.woff", weight: "400 700", style: "normal" }],
  variable: "--font-instrument",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
  adjustFontFallback: "Arial"
});

const anekTelugu = localFont({
  src: [{ path: "./fonts/AnekTelugu-sign.woff", weight: "700", style: "normal" }],
  variable: "--font-anek-telugu",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0C00-0C7F" }]
});

const anekKannada = localFont({
  src: [{ path: "./fonts/AnekKannada-sign.woff", weight: "700", style: "normal" }],
  variable: "--font-anek-kannada",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0C80-0CFF" }]
});

const anekDevanagari = localFont({
  src: [{ path: "./fonts/AnekDevanagari-sign.woff", weight: "700", style: "normal" }],
  variable: "--font-anek-devanagari",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0900-097F" }]
});

const fontVariables = [anek, instrument, anekTelugu, anekKannada, anekDevanagari].map((font) => font.variable).join(" ");

export const metadata: Metadata = {
  ...createMetadata({ path: null }),
  metadataBase: new URL(getSiteOrigin()),
  title: {
    default: siteConfig.title,
    template: "%s | VyapaarMate"
  },
  applicationName: siteConfig.name,
  authors: [{ name: company.name, url: getSiteOrigin() }],
  creator: company.name,
  publisher: company.name,
  category: "Business Software",
  classification: "Local business software, WhatsApp commerce, UPI payments, CRM",
  referrer: "strict-origin-when-cross-origin",
  manifest: "/manifest.webmanifest",
  verification: getSearchVerification(),
  appleWebApp: {
    capable: true,
    title: siteConfig.name,
    statusBarStyle: "default"
  },
  formatDetection: {
    telephone: false
  },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    shortcut: ["/icon.svg"],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  other: {
    "geo.region": launchSingleCityRestricted ? "IN-KA" : "IN",
    "geo.placename": siteConfig.market,
    "mobile-web-app-capable": "yes"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // The page stays put when the phone keyboard opens; KeyboardManager lifts docks and sheets above it.
  interactiveWidget: "resizes-visual",
  themeColor: "#ffffff",
  colorScheme: "light"
};

const LANG_WAIT = `try{var l=localStorage.getItem("vm.lang");if(/^(hi|te|ta|kn|ml|mr|bn|gu)$/.test(l||"")){document.documentElement.setAttribute("data-lang-wait","");document.documentElement.lang=l}}catch(e){}`;

/** Pages are made again at least hourly, so a price change shows on its day (an Admin's change shows at once). */
export const revalidate = 3600;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const facts = await platformForPage();
  return (
    <html lang={siteConfig.language} className={fontVariables} suppressHydrationWarning>
      <head>
        {/* A visit in an Indian language waits for its words instead of flashing English (LangWatch shows the page). */}
        <script dangerouslySetInnerHTML={{ __html: LANG_WAIT }} />
      </head>
      <body>
        <MarketingTags />
        <PlatformProvider facts={facts}>{children}</PlatformProvider>
        <Toaster />
        <KeyboardManager />
        <TableFit />
        <IssueWatch />
        <LangWatch />
        <DemoBoundary />
        <RouteAwareSpeedInsights />
      </body>
    </html>
  );
}
