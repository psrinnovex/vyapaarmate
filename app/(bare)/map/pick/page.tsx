import type { Metadata } from "next";
import { parsePin } from "@/features/geo";
import { createMetadata } from "@/lib/seo";
import MapPick from "@/screens/bare/map-pick";

export const metadata: Metadata = createMetadata({
  title: "Shop pin",
  description: "Put the pin on your shop on the map.",
  path: "/map/pick",
  noIndex: true
});

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** The shop pin map the phone apps open inside the app (apps/mobile src/screens/business/pin.tsx). */
export default async function Page({ searchParams }: { searchParams: Promise<{ at?: string | string[]; q?: string | string[] }> }) {
  const { at, q } = await searchParams;
  return <MapPick start={parsePin(one(at))} hint={one(q).slice(0, 200)} />;
}
