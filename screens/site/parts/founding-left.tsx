"use client";

import { useEffect, useState } from "react";

/** "Founding 100: Pro free for three months", with the real places left in each launch region. */
export function FoundingLeft() {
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
  const b = left?.bengaluru;
  const ap = left?.["andhra-pradesh"];
  const counts = left ? (b || ap ? ` ${b ?? 0} places left in Bengaluru, ${ap ?? 0} in Andhra Pradesh` : " All places are taken") : "";
  return <>Founding 100: Pro free for three months.{counts}</>;
}

/** The Founding 100 places left across both launch regions, for the home page. */
export function FoundingTotal() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/v2/billing/founding")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { left?: Record<string, number> } | null) => live && d?.left && setLeft(Object.values(d.left).reduce((a, b) => a + b, 0)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return <>{left === null ? "" : left > 0 ? ` ${left} places left.` : " All places are taken."}</>;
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
