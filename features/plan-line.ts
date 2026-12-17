import type { Shop } from "./sync/model";

const NAMES: Record<Shop["plan"], string> = { FREE: "Free", GROWTH: "Growth", PRO: "Pro" };

/** The shop's plan under Plan and billing on More (website and phone): "Pro, free till 26 May" */
export function planLine(shop: Pick<Shop, "plan" | "planStatus" | "planEnds">): string {
  const name = NAMES[shop.plan] ?? "Free";
  if (shop.planStatus !== "trialing" || !shop.planEnds) return name;
  return `${name}, free till ${new Date(shop.planEnds).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}`;
}
