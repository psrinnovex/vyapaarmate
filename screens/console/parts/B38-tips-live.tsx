"use client";

import Link from "@/ui/link";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "@/ui/vm";
import { setLocal, useLocal } from "./shop-ops-store";
import { OwnerSync, useShopData } from "./shop-ops";
import { BUSINESS } from "@/features/sync/business";
import { buildTips, type TipLink } from "@/features/notes/tips";

export function TipsLive() {
  return (
    <OwnerSync>
      <Tips />
    </OwnerSync>
  );
}

const HREF: Record<TipLink["to"], string> = { menu: "/console/menu", customers: "/console/customers", campaign: "/console/campaigns/new" };

function Tips() {
  const data = useShopData();
  const local = useLocal();
  // The same tips as the phone, from the business's own records (features/notes/tips).
  const tips = data.ready && data.now ? buildTips(data.world, BUSINESS, data.now).map((t) => ({ ...t, href: HREF[t.link.to] })) : [];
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
              <p style={{ fontWeight: "600" }}>{t.title}</p>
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
