import type { Metadata } from "next";
import { NoticeBar } from "@/features/platform-live";
import { SyncProvider } from "@/features/sync/react";
import { CustomerAccountSync, SyncNotices } from "@/screens/shop/parts/hooks";
import "@/screens/shop/shop.css";

export const metadata: Metadata = { robots: { index: true, follow: true } };

/** Customer pages: one phone-width column, centred on wider screens, on the customer's sync client. */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shop-shell vm">
      <NoticeBar app="customer" />
      <SyncProvider device="customer">
        {children}
        <SyncNotices />
        <CustomerAccountSync />
      </SyncProvider>
    </div>
  );
}
