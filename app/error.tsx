"use client";

import { useEffect } from "react";
import { SiteFooter, SiteHeader } from "@/features/shell/site-chrome";
import ErrorScreen from "@/screens/site/W25-error";
import "@/screens/site/site.css";

/** W25: something broke while showing a page. "Try again" re-renders the failed segment. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const reference = (error.digest ?? "").slice(0, 9) || undefined;
  return (
    <>
      <SiteHeader />
      <ErrorScreen retry={retry} reference={reference} />
      <SiteFooter />
    </>
  );
}
