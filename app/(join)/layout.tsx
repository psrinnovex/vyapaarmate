import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Registering a shop: the same phone-width column as customer pages. */
export default function JoinLayout({ children }: { children: React.ReactNode }) {
  return <div className="shop-shell vm">{children}</div>;
}
