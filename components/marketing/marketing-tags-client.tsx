"use client";

import Script from "next/script";
import { usePathname } from "@/ui/link";
import { useSyncExternalStore } from "react";
import { MarketingRuntime } from "@/components/marketing/marketing-runtime";

function marketingSuppressed(pathname: string | null) {
  // No analytics on account deletion, the consoles, or a customer's own pages.
  return (
    pathname === "/delete-account" ||
    pathname?.startsWith("/console") === true ||
    pathname?.startsWith("/admin") === true ||
    pathname?.startsWith("/me") === true ||
    pathname?.startsWith("/checkout") === true
  );
}

/** Analytics run only after the visitor says yes on the cookie choice (W22), saved as "vm.consent". */
function readConsent() {
  try {
    const raw = localStorage.getItem("vm.consent");
    return raw ? JSON.parse(raw)?.analytics === true : false;
  } catch {
    return false;
  }
}

function subscribeConsent(onChange: () => void) {
  window.addEventListener("vm:consent", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("vm:consent", onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useAnalyticsConsent() {
  return useSyncExternalStore(subscribeConsent, readConsent, () => false);
}

export function MarketingTagsClient({
  gtmId,
  gaMeasurementId
}: {
  gtmId: string;
  gaMeasurementId: string;
}) {
  const pathname = usePathname();
  const consented = useAnalyticsConsent();
  const mode = gtmId ? "gtm" : gaMeasurementId ? "ga4" : "none";

  if (!consented || marketingSuppressed(pathname)) return <MarketingRuntime mode="none" />;

  if (gtmId) {
    return (
      <>
        <Script
          id="google-tag-manager"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(gtmId)});`
          }}
        />
        <noscript>
          <iframe
            title="Google Tag Manager"
            src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        <MarketingRuntime mode={mode} />
      </>
    );
  }

  if (!gaMeasurementId) return <MarketingRuntime mode={mode} />;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`}
        strategy="afterInteractive"
      />
      <Script
        id="google-analytics"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(gaMeasurementId)},{send_page_view:false,anonymize_ip:true});`
        }}
      />
      <MarketingRuntime mode={mode} measurementId={gaMeasurementId} />
    </>
  );
}
