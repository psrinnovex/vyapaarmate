import { router } from "expo-router";
import { businessLanding } from "./landing";
import { onboardingStore } from "./stores";

/** After choosing the shop: the waiting screen while the team reviews it, else BA04 the first time on this phone, then the counter. */
export async function openCounter(status?: string) {
  const seen = await onboardingStore.load();
  router.replace(businessLanding(status, Boolean(seen.permissionsAsked)));
}
