"use client";

import { useEffect } from "react";

const FIELD = "input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([disabled]):not([readonly]), textarea:not([disabled]), select:not([disabled])";
const SCOPE = "[data-form], form, .sheet-panel, .phone-screen, .console-main, main";
const SUBMIT = "[data-submit], .phone-dock .btn.signal, .phone-dock .btn.ink, button[type=submit]";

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
 * keyboard and slide back down when it closes. The field being typed in scrolls to the middle of
 * what is still visible.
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

    const setInset = (px: number) => {
      const kb = Math.max(0, Math.round(px));
      if (kb === last) return;
      last = kb;
      root.style.setProperty("--kb", `${kb}px`);
      root.dataset.kb = kb > 80 ? "open" : "closed";
      if (kb > 80) revealFocused();
    };

    const fromViewport = () => {
      if (!vv) return;
      setInset(window.innerHeight - vv.height - vv.offsetTop);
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
    let revealTimer = 0;
    function revealFocused() {
      const el = document.activeElement;
      if (!isTyping(el)) return;
      window.clearTimeout(revealTimer);
      revealTimer = window.setTimeout(() => {
        const rect = el.getBoundingClientRect();
        const visibleTop = 64;
        const visibleBottom = (vv?.height ?? window.innerHeight) - 96;
        if (rect.top < visibleTop || rect.bottom > visibleBottom) {
          el.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
        }
      }, 60);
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
      window.clearTimeout(revealTimer);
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
