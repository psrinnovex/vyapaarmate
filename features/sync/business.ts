import { DEMO_OWNER_SHOP } from "./seed";

/**
 * The business the console screens work on. In the demo each board shows a seeded business
 * (counter: Sai Tiffins, salon: Glow, clinic: Care); with real sign-in all of them are the
 * signed-in owner's business. These are live bindings: screens read them when they render.
 */
export let BUSINESS = DEMO_OWNER_SHOP;
export let SALON_BUSINESS = "s_glow";
export let CLINIC_BUSINESS = "s_care";

export function adoptBusiness(shopId: string) {
  BUSINESS = shopId;
  SALON_BUSINESS = shopId;
  CLINIC_BUSINESS = shopId;
}
