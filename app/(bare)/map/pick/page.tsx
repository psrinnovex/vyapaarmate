import type { Metadata } from "next";
import { parsePin } from "@/features/geo";
import { createMetadata } from "@/lib/seo";
import MapPick from "@/screens/bare/map-pick";

export const metadata: Metadata = createMetadata({
  title: "Pin on the map",
  description: "Put the pin on the exact place on the map.",
  path: "/map/pick",
  noIndex: true
});

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** The pin map the phone apps open inside the app (apps/mobile src/screens/map-pick.tsx): the shop's pin, or with for=here a customer's place. */
export default async function Page({ searchParams }: { searchParams: Promise<{ at?: string | string[]; q?: string | string[]; for?: string | string[] }> }) {
  const { at, q, for: purpose } = await searchParams;
  return <MapPick start={parsePin(one(at))} hint={one(q).slice(0, 200)} purpose={one(purpose) === "here" ? "here" : "shop"} />;
}
