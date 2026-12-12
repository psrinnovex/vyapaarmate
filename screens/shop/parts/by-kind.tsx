"use client";

import type { ReactNode } from "react";
import { useShop } from "./hooks";

/**
 * Shops that joined for real are not in the sample catalogue the server reads, so their page
 * picks its layout once the shop has loaded: the service list for salons and clinics, the menu
 * for everyone else.
 */
export function ByKind({ slug, food, salon, clinic }: { slug: string; food: ReactNode; salon: ReactNode; clinic: ReactNode }) {
  const { shop } = useShop(slug);
  if (shop?.kind === "salon") return <>{salon}</>;
  if (shop?.kind === "clinic") return <>{clinic}</>;
  return <>{food}</>;
}
