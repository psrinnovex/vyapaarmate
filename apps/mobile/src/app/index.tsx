import { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import { isBusiness, SYNC_MODE, useAccount, useFollow, useSnapshot, VARIANT } from "@/sync";
import { routes } from "@/routes";
import { Splash } from "@/screens/splash";

/**
 * CA01 / BA01: the splash while the session is checked, then the app's first screen. An owner whose
 * shop is still with the team (waiting, or sent back for changes) goes to B10 instead of the counter.
 */
export default function Start() {
  const { loaded, account } = useAccount();
  const [shown, setShown] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const ownShop = VARIANT === "business" && SYNC_MODE === "remote" && isBusiness(account) ? (account?.shopId ?? null) : null;
  useFollow(ownShop ? { shops: [ownShop] } : null);
  const { world } = useSnapshot();
  const status = ownShop ? world.shops[ownShop]?.status : undefined;
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 700);
    const late = setTimeout(() => setGaveUp(true), 3000); // offline: open the counter as before
    return () => {
      clearTimeout(t);
      clearTimeout(late);
    };
  }, []);
  if (!loaded || !shown || (ownShop && !status && !gaveUp)) return <Splash />;
  if (VARIANT === "business") {
    if (!isBusiness(account)) return <Redirect href={routes.business.welcome} />;
    if (status === "PENDING" || status === "REJECTED") return <Redirect href={routes.business.join.waiting} />;
    return <Redirect href={routes.business.counter} />;
  }
  return <Redirect href={routes.customer.home} />;
}
