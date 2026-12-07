import { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import { isBusiness, useAccount, VARIANT } from "@/sync";
import { routes } from "@/routes";
import { Splash } from "@/screens/splash";

/** CA01 / BA01: the splash while the session is checked, then the app's first screen. */
export default function Start() {
  const { loaded, account } = useAccount();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 700);
    return () => clearTimeout(t);
  }, []);
  if (!loaded || !shown) return <Splash />;
  if (VARIANT === "business") return <Redirect href={isBusiness(account) ? routes.business.counter : routes.business.welcome} />;
  return <Redirect href={routes.customer.home} />;
}
