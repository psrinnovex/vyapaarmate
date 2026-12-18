/** How close (px) a section heading must come to the tabs to count as reached. */
const NEAR = 8;

/**
 * The menu section the tabs mark at scroll position y. `tops` are, in menu order, the scroll
 * positions that put each section's heading right under the tabs. At the end of the page the last
 * sections can't reach the tabs, so the last one is marked, unless the one tapped is still in view.
 */
export function sectionAt({ y, tops, end, current }: { y: number; tops: { id: string; at: number }[]; end: boolean; current: string | null }): string | null {
  if (!tops.length) return null;
  if (end && y > 0) {
    const kept = tops.find((t) => t.id === current);
    return kept && kept.at >= y - NEAR ? kept.id : tops[tops.length - 1].id;
  }
  let id = tops[0].id;
  for (const t of tops) if (t.at <= y + NEAR) id = t.id;
  return id;
}

/** Where the tab strip scrolls so the marked tab sits in its middle; null before the tab is measured. */
export function tabScrollX(tab: { x: number; w: number } | undefined, strip: number): number | null {
  if (!tab) return null;
  return Math.max(0, Math.round(tab.x - (strip - tab.w) / 2));
}
