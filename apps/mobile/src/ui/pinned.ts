import { Children, isValidElement, type ReactNode } from "react";

/**
 * A screen's title bar stays at the top while the page scrolls under it. A component marks itself
 * with pinned(); Screen pins it when it is the screen's first child.
 */
const PINNED = new WeakSet<object>();

export function pinned<T extends object>(component: T): T {
  PINNED.add(component);
  return component;
}

/** The first child, when it asked to stay at the top, and the rest of the screen. */
export function splitPinned(children: ReactNode): { head: ReactNode; rest: ReactNode[] } {
  const list = Children.toArray(children);
  const first = list[0];
  if (isValidElement(first) && typeof first.type !== "string" && PINNED.has(first.type as object)) return { head: first, rest: list.slice(1) };
  return { head: null, rest: list };
}
