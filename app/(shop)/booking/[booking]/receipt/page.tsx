import type { Metadata } from "next";
import Screen, { title } from "@/screens/shop/C14-receipt-clinic";

export const metadata: Metadata = { title, robots: { index: false, follow: false } };

/** The key is the order's tracking token; unknown keys show the not-found page once the demo data loads. */
export default async function Page({ params }: { params: Promise<{ booking: string }> }) {
  const { booking } = await params;
  return <Screen bookingKey={booking} />;
}
