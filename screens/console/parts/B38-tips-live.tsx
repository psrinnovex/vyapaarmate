"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "@/ui/vm";
import { setLocal, useLocal } from "./shop-ops-store";
import { OwnerSync, useShopData } from "./shop-ops";

export function TipsLive() {
  return (
    <OwnerSync>
      <Tips />
    </OwnerSync>
  );
}

interface Tip {
  id: string;
  title: string;
  why: string;
  label: string;
  href: string;
}

function Tips() {
  const data = useShopData();
  const local = useLocal();
  const tips: Tip[] = [];
  if (data.ready) {
    const history = data.world.history.filter((d) => d.shopId === data.shop.id);
    const soldOut = history.filter((d) => d.soldOutAt);
    const tracked = data.items.filter((i) => i.stock !== null).sort((a, b) => b.sold - a.sold)[0];
    if (tracked && soldOut.length)
      tips.push({
        id: "stock",
        title: `Make 10 more ${tracked.name.toLowerCase()} portions on busy days`,
        why: `Why: It sold out by ${soldOut[soldOut.length - 1].soldOutAt} on ${soldOut.length} of the last ${history.length} days.`,
        label: "Raise stock",
        href: "/console/menu"
      });
    const quiet = data.customers.filter((c) => !c.updates).length;
    tips.push({
      id: "ready",
      title: "Turn on Ready messages for every order",
      why: `Why: ${quiet || "Some"} customers waited at the counter without a Ready message this week.`,
      label: "Turn on",
      href: "/console/settings/whatsapp"
    });
    const away = data.customers.filter((c) => c.offers && data.now - c.lastAt > 7 * 86_400_000).length;
    if (away)
      tips.push({
        id: "remind",
        title: `Remind ${away} regulars you haven't seen in a week`,
        why: `Why: They agreed to offers. About ₹${away} in WhatsApp costs.`,
        label: "Write a message",
        href: "/console/campaigns/new"
      });
  }
  const shown = tips.filter((t) => !local.tips.includes(t.id));

  return (
    <div className="ops">
      {!data.ready && (
        <p className="muted" role="status" style={{ marginTop: 10 }}>
          Reading your orders…
        </p>
      )}
      <AnimatePresence initial={false}>
        {shown.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0, marginTop: 0 }} style={{ overflow: "hidden" }}>
            <div className="card" style={{ padding: "14px", marginTop: "10px" }}>
              <p style={{ fontWeight: "700" }}>{t.title}</p>
              <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
                {t.why}
              </p>
              <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                <Link className="btn out sm" href={t.href} transitionTypes={["nav-forward"]}>
                  {t.label}
                </Link>
                <button
                  className="btn ghost sm"
                  type="button"
                  onClick={() => {
                    setLocal((s) => ({ tips: [...s.tips, t.id] }));
                    toast("Thanks. You'll see fewer tips like this.", { tone: "ok", action: { label: "Undo", onClick: () => setLocal((s) => ({ tips: s.tips.filter((x) => x !== t.id) })) } });
                  }}
                >
                  Not useful
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      {data.ready && !shown.length && (
        <p className="muted" style={{ marginTop: 14 }}>
          No tips right now. New ones come from tomorrow&apos;s orders.
        </p>
      )}
    </div>
  );
}
