"use client";

import { useEffect } from "react";

const FIELD = "input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([disabled]):not([readonly]), textarea:not([disabled]), select:not([disabled])";
const SCOPE = "[data-form], form, .sheet-panel, .phone-screen, .console-main, main";
const SUBMIT = "[data-submit], .phone-dock .btn.signal, .phone-dock .btn.ink, button[type=submit]";

/** Bars that stay on screen over the page: bottom docks, save and bill bars; the top headers. */
const BOTTOM_BARS = ".phone-dock, .save-bar, .bill-bar, .console-bottom, [data-kb-bar]";
const TOP_BARS = ".site-header, .console-top, .s-legal-pick, [data-top-bar]";

function shown(el: HTMLElement) {
  if (!el.offsetParent && getComputedStyle(el).position !== "fixed") return false;
  const style = getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && el.getBoundingClientRect().height > 0;
}

/** The box that scrolls the field: a sheet or panel that scrolls by itself, else the page. */
function scrollParentOf(el: Element): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) break;
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return document.scrollingElement ?? document.documentElement;
}

function isTyping(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  return !!el && el.matches?.(FIELD);
}

function fieldsIn(scope: Element) {
  return Array.from(scope.querySelectorAll<HTMLElement>(FIELD)).filter((el) => el.offsetParent !== null && !el.closest(".otp"));
}

/**
 * Page-wide keyboard behaviour, mounted once in the root layout.
 *
 * Phone keyboards: tracks how much of the screen the on-screen keyboard covers and writes it to
 * --kb on <html> (and data-kb="open"), so bottom action bars, sheets and toasts ride up above the
 * keyboard and slide back down when it closes. The page gets the keyboard's height of room at its
 * end, and the field being typed in (with its label and hint) scrolls into what is still visible:
 * under the header, above the keyboard and whatever dock rides on it. The last field of a form
 * included.
 *
 * Hardware keys: Enter in a field moves to the next field of the same form, and on the last field
 * presses the form's main button. Escape leaves a field. Each field gets the right Enter label on
 * phone keyboards ("Next" or "Done").
 */
export function KeyboardManager() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    let last = -1;

    let lastRoom = -1;
    // --kb: how far bars lift to sit on the keyboard. --kb-room: the keyboard's own height, the room
    // the page gets at its end; it stays put while Safari pans the page under an open keyboard.
    const setInset = (px: number, roomPx = px) => {
      const kb = Math.max(0, Math.round(px));
      const room = kb > 80 ? Math.max(kb, Math.round(roomPx)) : 0;
      if (room !== lastRoom) {
        lastRoom = room;
        root.style.setProperty("--kb-room", `${room}px`);
      }
      if (kb === last) return;
      const opening = last <= 80 && kb > 80;
      last = kb;
      root.style.setProperty("--kb", `${kb}px`);
      root.dataset.kb = kb > 80 ? "open" : "closed";
      if (opening || (kb > 80 && document.activeElement && isTyping(document.activeElement))) revealFocused();
    };

    const fromViewport = () => {
      if (!vv) return;
      setInset(window.innerHeight - vv.height - vv.offsetTop, window.innerHeight - vv.height);
    };

    // Chromium's VirtualKeyboard API gives exact geometry and lets the page draw under the keyboard.
    const nav = navigator as Navigator & { virtualKeyboard?: EventTarget & { overlaysContent: boolean; boundingRect: DOMRect } };
    const vk = nav.virtualKeyboard;
    const onGeometry = () => vk && setInset(vk.boundingRect.height);
    if (vk && matchMedia("(pointer: coarse)").matches) {
      vk.overlaysContent = true;
      vk.addEventListener("geometrychange", onGeometry);
    } else if (vv) {
      vv.addEventListener("resize", fromViewport);
      vv.addEventListener("scroll", fromViewport);
    }

    const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
    let revealTimers: number[] = [];
    // Run once the keyboard has opened, and again once the docks have finished riding up on it.
    function revealFocused() {
      for (const t of revealTimers) window.clearTimeout(t);
      revealTimers = [80, 340].map((ms) => window.setTimeout(reveal, ms));
    }
    function reveal() {
      const el = document.activeElement;
      if (!isTyping(el) || root.dataset.kb !== "open") return;
      // The field with its label, hint and error, when that fits; otherwise the field alone.
      const group = el.closest<HTMLElement>("label, .lbl, [data-field]");
      const band = visibleBand(el);
      const room = band.bottom - band.top;
      const target = group && group.getBoundingClientRect().height <= room ? group : el;
      const rect = target.getBoundingClientRect();
      if (rect.top >= band.top && rect.bottom <= band.bottom) return;
      // Below the band: lift it to just above the dock; above: bring it down under the header.
      const delta = rect.bottom > band.bottom && rect.height <= room ? rect.bottom - band.bottom + Math.min(48, (room - rect.height) / 2) : rect.top - band.top - Math.min(24, Math.max(0, (room - rect.height) / 2));
      scrollParentOf(el).scrollBy({ top: delta, behavior: reduced() ? "auto" : "smooth" });
    }

    /** What is still visible while typing: under the headers, above the keyboard and the docks. */
    function visibleBand(el: Element) {
      const vTop = vv ? vv.offsetTop : 0;
      let top = vTop;
      let bottom = Math.min(window.innerHeight - last, vv ? vv.offsetTop + vv.height : window.innerHeight);
      const mid = (top + bottom) / 2;
      for (const bar of Array.from(document.querySelectorAll<HTMLElement>(BOTTOM_BARS))) {
        if (bar.contains(el) || !shown(bar)) continue;
        const r = bar.getBoundingClientRect();
        if (r.top > mid && r.top < bottom) bottom = r.top;
      }
      for (const bar of Array.from(document.querySelectorAll<HTMLElement>(TOP_BARS))) {
        if (bar.contains(el) || !shown(bar)) continue;
        const r = bar.getBoundingClientRect();
        if (r.bottom < mid && r.bottom > top) top = r.bottom;
      }
      return { top: top + 12, bottom: bottom - 12 };
    }

    const labelEnter = (el: HTMLInputElement | HTMLTextAreaElement) => {
      if (el.tagName === "TEXTAREA" || el.getAttribute("enterkeyhint")) return;
      const scope = el.closest(SCOPE);
      if (!scope) return;
      const fields = fieldsIn(scope);
      const i = fields.indexOf(el);
      el.setAttribute("enterkeyhint", i >= 0 && i < fields.length - 1 ? "next" : el.type === "search" ? "search" : "done");
    };

    const onFocusIn = (event: FocusEvent) => {
      const el = event.target as Element;
      if (!isTyping(el)) return;
      labelEnter(el);
      if (root.dataset.kb === "open") revealFocused();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const el = event.target as Element;
      if (!isTyping(el) || event.isComposing) return;
      if (event.key === "Escape") {
        if (!el.closest(".sheet-panel, [role=dialog]")) (el as HTMLElement).blur();
        return;
      }
      if (event.key !== "Enter" || el.tagName === "TEXTAREA" || event.shiftKey || event.altKey) return;
      if ((el as HTMLInputElement).type === "search" || el.closest("form, [data-enter=native]")) return;
      const scope = el.closest(SCOPE);
      if (!scope) return;
      const fields = fieldsIn(scope);
      const i = fields.indexOf(el as HTMLElement);
      if (i >= 0 && i < fields.length - 1) {
        event.preventDefault();
        fields[i + 1].focus();
        return;
      }
      const submit = scope.querySelector<HTMLElement>(SUBMIT) ?? document.querySelector<HTMLElement>(".phone-dock .btn.signal");
      if (submit) {
        event.preventDefault();
        (el as HTMLElement).blur();
        submit.click();
      }
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
      vk?.removeEventListener("geometrychange", onGeometry);
      vv?.removeEventListener("resize", fromViewport);
      vv?.removeEventListener("scroll", fromViewport);
      for (const t of revealTimers) window.clearTimeout(t);
    };
  }, []);
  return null;
}

type Combo = string;

/**
 * Page shortcuts, ignored while typing. Keys are like "a", "?", "/", "Escape", "mod+k", "g o" (two keys in a row).
 */
export function useShortcuts(map: Record<Combo, (event: KeyboardEvent) => void>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let pending = "";
    let timer = 0;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as Element;
      if (isTyping(target) && event.key !== "Escape") return;
      if ((target as HTMLElement).isContentEditable) return;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const combo = `${mod ? "mod+" : ""}${key}`;
      const seq = pending ? `${pending} ${combo}` : combo;
      if (map[seq]) {
        event.preventDefault();
        pending = "";
        map[seq](event);
        return;
      }
      if (!mod && Object.keys(map).some((k) => k.startsWith(`${combo} `))) {
        pending = combo;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => (pending = ""), 900);
        return;
      }
      pending = "";
      if (map[combo]) {
        event.preventDefault();
        map[combo](event);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [map, enabled]);
}
