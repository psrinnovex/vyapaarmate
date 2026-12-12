"use client";

import { Switch, toast } from "@/ui/vm";
import { useBoard, useBoardShop } from "./settings-form";

const ROW = { display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc", color: "inherit" } as const;

/**
 * B42 Ways to order: pickup and, at a tiffin centre, eat here. Customers need one of them, so the
 * last one on can't be turned off (the server refuses it too).
 */
export function WaysToOrder() {
  const board = useBoard();
  const shop = useBoardShop();
  const tiffin = !shop || shop.kind === "tiffin";
  const pickup = (board.get("pickup") as boolean | undefined) ?? true;
  const eatHere = tiffin && ((board.get("eatHere") as boolean | undefined) ?? true);
  const set = (name: "pickup" | "eatHere", on: boolean) => {
    const other = name === "pickup" ? eatHere : pickup;
    if (!on && !other && !shop?.delivery) return toast("Keep pickup or eat here on, so customers can order", { tone: "bad" });
    board.set(name, on);
  };
  return (
    <>
      <div style={ROW}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Pickup</b>
        </span>
        <Switch label="Pickup" on={pickup} onChange={(on) => set("pickup", on)} />
      </div>
      {tiffin && (
        <div style={ROW}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            <b style={{ fontWeight: "600" }}>Eat here</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Customer gives a table number
            </span>
          </span>
          <Switch label="Eat here" on={eatHere} onChange={(on) => set("eatHere", on)} />
        </div>
      )}
    </>
  );
}
