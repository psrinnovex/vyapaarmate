"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Tables that don't fit, mounted once in the root layout.
 *
 * Every `.tbl` gets each cell's column name as `data-label`. On a phone, or wherever a table is wider
 * than the room it has (a tablet, a console beside its menu, longer words in another language), it is
 * marked `data-cards` and vm.css makes each row a small card: the first cell as its title, every other
 * cell as "label  value" under it. Nothing runs off the right edge or needs sideways scrolling.
 */
export function TableFit() {
  useEffect(() => {
    const label = (table: HTMLTableElement) => {
      const heads = table.tHead?.rows[0];
      if (!heads) return;
      const names: string[] = [];
      for (const th of Array.from(heads.cells)) for (let i = 0; i < th.colSpan; i++) names.push(th.textContent?.trim() ?? "");
      for (const body of Array.from(table.tBodies))
        for (const row of Array.from(body.rows)) {
          let col = 0;
          for (const cell of Array.from(row.cells)) {
            const name = names[col] ?? "";
            if (cell.dataset.label !== name) cell.dataset.label = name;
            col += cell.colSpan;
          }
        }
      table.dataset.fit = "";
      const box = table.parentElement;
      if (!box) return;
      sizes.observe(box);
      if (window.innerWidth < 600) return table.setAttribute("data-cards", "");
      // Measured as a table, before the browser draws: too wide for its box means cards.
      table.removeAttribute("data-cards");
      const { paddingLeft, paddingRight } = getComputedStyle(box);
      table.toggleAttribute("data-cards", table.offsetWidth > box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) + 1);
    };
    const all = () => document.querySelectorAll<HTMLTableElement>("table.tbl").forEach(label);
    let queued = 0;
    const later = () => {
      if (queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        all();
      });
    };
    const widths = new WeakMap<Element, number>();
    const sizes = new ResizeObserver((entries) => {
      let changed = false;
      for (const { target, contentRect } of entries) {
        changed ||= widths.get(target) !== contentRect.width;
        widths.set(target, contentRect.width);
      }
      if (changed) later();
    });
    all();
    const observer = new MutationObserver(later);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      sizes.disconnect();
      observer.disconnect();
      cancelAnimationFrame(queued);
    };
  }, []);
  return null;
}

/** Splits a long list into pages. The page resets when the list's filter changes (`key`). */
export function usePaged<T>(items: T[], size = 20, key: unknown = null) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const last = useRef(key);
  useEffect(() => {
    if (last.current !== key) {
      last.current = key;
      setPage(0);
    }
  }, [key]);
  const at = Math.min(page, pages - 1);
  const rows = useMemo(() => items.slice(at * size, at * size + size), [items, at, size]);
  return { rows, page: at, pages, total: items.length, from: items.length ? at * size + 1 : 0, to: Math.min(items.length, at * size + size), setPage };
}

/** Page numbers under a list: Previous, numbered pages around the current one, Next. */
export function Pager({ paged, label = "items", top }: { paged: ReturnType<typeof usePaged<unknown>>; label?: string; top?: React.RefObject<HTMLElement | null> }) {
  const self = useRef<HTMLElement>(null);
  const { page, pages, total, from, to, setPage } = paged;
  if (pages <= 1) return null;
  // A new page starts at the top of its list: the list's box when given, else the table or list just before the page numbers.
  const go = (p: number) => {
    setPage(p);
    const before = self.current?.previousElementSibling;
    const el = top?.current ?? (before instanceof HTMLElement ? before : null);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 72;
      if (y < window.scrollY) window.scrollTo({ top: Math.max(0, y), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  };
  const nums: (number | "gap")[] = [];
  for (let p = 0; p < pages; p++) {
    if (p === 0 || p === pages - 1 || Math.abs(p - page) <= 1) nums.push(p);
    else if (nums[nums.length - 1] !== "gap") nums.push("gap");
  }
  return (
    <nav ref={self} className="pager" aria-label={`Pages of ${label}`}>
      <span className="pager-count muted">
        {from} to {to} of {total} {label}
      </span>
      <span className="pager-nums">
        <button type="button" className="pager-btn" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Previous page">
          Previous
        </button>
        {nums.map((p, i) =>
          p === "gap" ? (
            <span key={`g${i}`} className="pager-gap" aria-hidden="true">
              …
            </span>
          ) : (
            <button key={p} type="button" className={`pager-num${p === page ? " on" : ""}`} aria-current={p === page ? "page" : undefined} aria-label={`Page ${p + 1}`} onClick={() => go(p)}>
              {p + 1}
            </button>
          )
        )}
        <button type="button" className="pager-btn" onClick={() => go(page + 1)} disabled={page === pages - 1} aria-label="Next page">
          Next
        </button>
      </span>
    </nav>
  );
}
