"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, PhoneScreen, toast } from "@/ui/vm";
import { inr } from "./checks";
import { Field, FieldError, FormProvider } from "./form";
import { addMenuItems, joinStore, TitleHead, useJoinForm } from "./join";

interface Parsed {
  name: string;
  price: number | null;
  line: string;
  dup: boolean;
}

/** "Idli 2 pcs 40" becomes Idli, 2 pieces at ₹40: the last number on a line is its price. */
export function parseMenu(text: string): Parsed[] {
  const seen = new Set<string>();
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.*?)[\s,:-]*(?:₹|rs\.?\s*)?(\d{1,5}(?:\.\d{1,2})?)\s*(?:\/-)?$/i);
      let name = (m ? m[1] : line).trim().replace(/[\s,:-]+$/, "");
      name = name.replace(/\s(\d+)\s*(pcs?|pieces?)$/i, ", $1 pieces");
      name = name.charAt(0).toUpperCase() + name.slice(1);
      const key = name.toLowerCase();
      const dup = seen.has(key);
      seen.add(key);
      return { name, price: m && name ? Math.round(Number(m[2]) * 100) : null, line, dup };
    });
}

/** B13: paste a menu as text; the list underneath shows what will be added. */
export function QuickMenuStep() {
  const { data, form } = useJoinForm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = parseMenu(data.menuText);
  const good = items.filter((i) => i.price !== null && i.price > 0 && !i.dup);
  const add = async () => {
    if (!good.length) {
      setError("Type at least one item with its price, like Masala dosa 80.");
      return;
    }
    setError(null);
    setBusy(true);
    if (data.shopId) await addMenuItems(data.shopId, good.map((i) => ({ name: i.name, price: i.price as number })));
    joinStore.set((cur) => ({ menuAdded: good.length, ready: { ...cur.ready, menu: true } }));
    setBusy(false);
    toast(`${good.length} ${good.length === 1 ? "item" : "items"} added to your menu`, { tone: "ok" });
    router.push("/console/menu", { transitionTypes: ["nav-forward"] });
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="join"
        pad="48px 18px 0"
        bottom={
          <div style={{ display: "grid", gap: "8px" }}>
            {error && <FieldError>{error}</FieldError>}
            <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%" }} onClick={() => void add()} disabled={!good.length}>
              Add {good.length} {good.length === 1 ? "item" : "items"}
            </button>
          </div>
        }
      >
        <TitleHead back="/join/ready" title="Add your menu fast" />
        <Field
          name="menuText" placeholder={"Idli 2 pcs 40\nMasala dosa 80\nFilter coffee 25"}
          label="Type or paste: one item per line, then the price"
          multiline
          rows={6}
          className="menu-paste"
          labelStyle={{ marginTop: "12px" }}
          style={{ height: "140px", alignItems: "flex-start" }}
          spellCheck={false}
        />
        <p style={{ fontWeight: "600", marginTop: "16px" }} aria-live="polite">
          {items.length ? (
            <>
              We found {good.length} {good.length === 1 ? "item" : "items"} <span className="chip new">Check them</span>
            </>
          ) : (
            "Nothing yet: one item per line"
          )}
        </p>
        {items.map((it, i) => (
          <p key={`${it.line}-${i}`} className="arrive" style={{ display: "flex", gap: "10px", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #dfe3dc", fontSize: "15px" }}>
            <span className="veg"></span>
            <span style={{ flex: "1", minWidth: 0 }}>{it.name || it.line}</span>
            {it.dup ? (
              <span className="chip wait">Twice, added once</span>
            ) : it.price === null || it.price <= 0 ? (
              <span className="chip bad">
                <Icon name="alert" size={14} />
                No price
              </span>
            ) : (
              <span className="num" style={{ fontSize: "17px" }}>
                {inr(it.price)}
              </span>
            )}
          </p>
        ))}
        <p className="muted" style={{ fontSize: "13px", marginTop: "8px" }}>
          Everything starts as veg. Change the mark, photo and GST rate for each item later.
        </p>
        <div className="card" style={{ padding: "10px 14px", marginTop: "10px", display: "flex", gap: "10px", alignItems: "center", opacity: ".6" }}>
          <Icon name="image" size={20} />
          <span style={{ flex: "1", fontSize: "14px" }}>Photo of a printed menu</span>
          <span className="chip">Coming later</span>
        </div>
      </PhoneScreen>
    </FormProvider>
  );
}
