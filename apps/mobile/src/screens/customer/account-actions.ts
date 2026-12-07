import { useCallback } from "react";
import { router, useNavigation } from "expo-router";
import { signOut, unregisterPushToken } from "@/sync";
import { toast } from "@/ui";
import { routes } from "@/routes";
import { flowDepth } from "./sign-in-flow";

/**
 * Signs out on this phone: stops its notifications (while the session still works), forgets the
 * token, and reloads as a guest. Lands on the Account tab, as the website lands on sign-in.
 */
export async function signOutHere() {
  await unregisterPushToken();
  await signOut();
  toast("Signed out on this phone", { tone: "ok" });
  router.navigate(routes.customer.account);
}

/**
 * Closes the sign-in screens (C18 to C20b) and returns to the screen that opened them; with
 * nothing under them (opened from a link), goes to `fallback`.
 */
export function useLeaveSignIn(fallback = routes.customer.account) {
  const navigation = useNavigation();
  return useCallback(() => {
    const names = navigation.getState()?.routes.map((r) => r.name) ?? [];
    const depth = flowDepth(names);
    if (depth > 0) router.dismiss(depth);
    else router.replace(fallback);
  }, [navigation, fallback]);
}
