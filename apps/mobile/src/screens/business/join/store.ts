import { router, type Href } from "expo-router";
import { routes } from "@/routes";
import { createKept } from "../kept";
import { clearSamples, REAL_JOIN, type JoinData } from "./logic";

/**
 * The registration answers, kept on the phone as they are typed, so an owner can stop and
 * continue later (and a back step keeps them). Every registration starts empty, the demo too:
 * Sri Sai Tiffins only appears as grey examples inside the fields.
 */
export const joinStore = createKept<JoinData>("vm.join.v1", REAL_JOIN, clearSamples);

export const useJoin = () => joinStore.useValue();

/**
 * Where Continue goes: back to the fix list (B11) while the team has asked for changes, as the
 * website's useStepNav does.
 */
export function goStep(to: Href) {
  const target = joinStore.get().review === "changes" && to !== routes.business.join.changes ? routes.business.join.changes : to;
  router.push(target);
}

export interface PlanState {
  current: "pro-founding" | "pro" | "growth" | "free";
  cycle: "month" | "year";
  /** Founding 100: Pro is free until this day. */
  freeUntil: string;
  /** What happens when the free period or the paid month ends. */
  after: "keep" | "free";
  paidAt: number | null;
  nextCharge: number | null;
}

/** The shop's plan as the plan pages show it (plan payment isn't live on the server: kept on the phone, as on the website). */
export const planStore = createKept<PlanState>("vm.plan.v1", {
  current: "pro-founding",
  cycle: "month",
  freeUntil: "26 May 2027",
  after: "keep",
  paidAt: null,
  nextCharge: null,
});

export const PLAN_NAMES: Record<PlanState["current"], string> = { "pro-founding": "Pro", pro: "Pro", growth: "Growth", free: "Free" };
