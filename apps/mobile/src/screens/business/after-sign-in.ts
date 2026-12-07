import { router } from "expo-router";
import { routes } from "@/routes";
import { onboardingStore } from "./stores";

/** After choosing the shop: BA04 the first time on this phone, then the counter. */
export async function openCounter() {
  const seen = await onboardingStore.load();
  router.replace(seen.permissionsAsked ? routes.business.counter : routes.business.permissions);
}
