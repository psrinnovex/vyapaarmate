"use client";

import { useEffect, useState } from "react";
import { regionOpen } from "@/features/billing/place";
import { usePlatform } from "@/features/platform-live";

const NAMES: Record<string, string> = { bengaluru: "Bengaluru", "andhra-pradesh": "Andhra Pradesh" };

/**
 * The Founding 100 places left, " 50 places left in Bengaluru": only for the launch regions we are open in
 * now. A region's places are kept for the day it opens.
 */
function usePlacesLeft() {
  const { served } = usePlatform();
  const [left, setLeft] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/v2/billing/founding")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { left?: Record<string, number> } | null) => live && d?.left && setLeft(d.left))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!left) return "";
  const open = Object.keys(NAMES).filter((region) => regionOpen(served, region));
  if (!open.length) return "";
  if (!open.some((region) => left[region])) return " All places are taken";
  return ` ${open.map((region, i) => `${left[region] ?? 0}${i ? "" : " places left"} in ${NAMES[region]}`).join(", ")}`;
}

/** "Founding 100: Pro free for three months", with the real places left. */
export function FoundingLeft() {
  return <>Founding 100: Pro free for three months.{usePlacesLeft()}</>;
}

/** The same places inside the home page's sentence. */
export function FoundingTotal() {
  const left = usePlacesLeft();
  return <>{left && `${left}.`}</>;
}

/** One public number (shops, cities, orders), formatted with Indian digit grouping. */
export function PublicStat({ name }: { name: "shops" | "cities" | "orders" }) {
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/v2/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Record<string, number> | null) => live && d && setValue(d[name] ?? 0))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [name]);
  return <>{value === null ? "–" : value.toLocaleString("en-IN")}</>;
}
