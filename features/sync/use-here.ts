"use client";

import { useSyncExternalStore } from "react";
import { onHere, readHere, type Here } from "./here";

/** Where this customer is (./here), for components; null until known and on the server. */
export function useHere(): Here | null {
  return useSyncExternalStore(onHere, readHere, () => null);
}
