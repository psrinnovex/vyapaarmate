import { useState } from "react";

/**
 * Which rows arrived after the screen first showed its data: only those get an entrance, so a
 * screen opens still and live arrivals spring in (one entrance, not every card flying in).
 */
export function useFresh(ready: boolean, ids: string[]) {
  const [seen, setSeen] = useState<Set<string> | null>(null);
  if (ready && !seen) setSeen(new Set(ids));
  return (id: string) => seen !== null && !seen.has(id);
}
