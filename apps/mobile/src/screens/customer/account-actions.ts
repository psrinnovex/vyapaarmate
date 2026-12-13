import { useCallback } from "react";
import { router, useNavigation } from "expo-router";
import { signOut, unregisterPushToken } from "@/sync";
import { toast } from "@/ui";
import { routes } from "@/routes";
import { backToTask, flowDepth } from "./sign-in-flow";
import { clearProfile } from "./profile";
import { forgetCustomer } from "./store";

/**
 * Signs out on this phone: stops its notifications (while the session still works), forgets the
 * token and the person's details, and reloads as a guest. Lands on the Account tab with nothing
 * behind it, so Back can't reopen a signed-in screen.
 */
export async function signOutHere() {
  await unregisterPushToken();
  await signOut();
  forgetCustomer();
  clearProfile();
  toast("Signed out on this phone", { tone: "ok" });
  if (router.canDismiss()) router.dismissAll();
  router.replace(routes.customer.account);
}

/**
 * Closes the sign-in screens (C18 to C20b). Opened from the cart, checkout or a shop, it returns
 * there; opened from a tab or a link, it lands on the Home tab.
 */
export function useLeaveSignIn() {
  const navigation = useNavigation();
  return useCallback(() => {
    const stack = navigation.getState()?.routes ?? [];
    const names = stack.map((r) => r.name);
    // The flow's first screen: ?add=phone there means it was opened to add a phone, not to sign in
    const opened = stack[names.length - flowDepth(names)]?.params as { add?: string } | undefined;
    const depth = backToTask(names, opened?.add === "phone");
    if (depth > 0) return router.dismiss(depth);
    if (router.canDismiss()) router.dismissAll();
    router.replace(routes.customer.home);
  }, [navigation]);
}
