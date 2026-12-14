"use client";

import { Fragment, type CSSProperties } from "react";
import { FOOD_LABEL, guessFood } from "@/features/food-mark";
import type { FoodType } from "@/features/sync/model";
import { Seg } from "./controls";

export const FOODS: FoodType[] = ["VEG", "EGG", "NON_VEG"];

/** The class of the FSSAI mark: green dot for veg, red triangle for non-veg and for egg. */
export const markClass = (food: FoodType) => (food === "VEG" ? "veg" : food === "EGG" ? "egg" : "nonveg");

/**
 * The mark a food item is saved with: the owner's choice, or else the one its name points to. The
 * owner's own choice always wins once made.
 */
export function foodOf(picked: FoodType | null, name: string): { food: FoodType | null; guessed: boolean } {
  if (picked) return { food: picked, guessed: false };
  const guess = guessFood(name);
  return { food: guess, guessed: !!guess };
}

/**
 * Veg, egg or non-veg for a food item, with the FSSAI marks. Until the owner picks, it follows the
 * item's name and says so; with nothing to go on it asks, and `error` shows once they try to save.
 */
export function FoodField({ picked, name, onPick, error, style, id }: { picked: FoodType | null; name: string; onPick: (food: FoodType) => void; error?: string | null; style?: CSSProperties; id?: string }) {
  const { food, guessed } = foodOf(picked, name);
  const note = error ?? (guessed ? "Marked from the name, change it if that is wrong" : !food ? "Choose veg, egg or non-veg" : null);
  return (
    <div style={style} id={id}>
      <Seg
        index={food ? FOODS.indexOf(food) : -1}
        onChange={(i) => onPick(FOODS[i])}
        label="Food type"
        style={{ display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", fontSize: "15px", outline: error ? "1.5px solid #c62828" : undefined }}
        onStyle={{ flex: "1", display: "flex", gap: "8px", alignItems: "center", justifyContent: "center", padding: "8px 12px", borderRadius: "7px", fontWeight: "600", background: "#fff", color: "#000", boxShadow: "0 1px 2px rgba(0,0,0,.08)" }}
        offStyle={{ flex: "1", display: "flex", gap: "8px", alignItems: "center", justifyContent: "center", padding: "8px 12px", borderRadius: "7px", fontWeight: "500", background: "transparent", color: "#3d443b" }}
        items={FOODS.map((f) => (
          <Fragment key={f}>
            <span className={markClass(f)} aria-hidden />
            {FOOD_LABEL[f]}
          </Fragment>
        ))}
      />
      {note && (
        <p className={error ? "field-error" : "hint"} role={error ? "alert" : undefined} style={{ fontSize: "13px", marginTop: "6px" }}>
          {note}
        </p>
      )}
    </div>
  );
}
