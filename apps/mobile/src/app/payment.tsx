import { useEffect } from "react";
import { router } from "expo-router";

/**
 * Where a payment page sends the payer back (…://payment?payment=…&status=…). The screen that
 * opened the page reads the result from the server, so this only returns to it.
 */
export default function PaymentReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  return null;
}
