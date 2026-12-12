"use client";

import type React from "react";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/ui/vm/icon";
import { LANGS, type Lang } from "./langs";
import { setLang, useLang } from "./store";
import { prepareDevice } from "./watch";

/**
 * The language button for headers: a globe and the current language in its own script, opening a
 * short list of all nine. `iconOnly` keeps just the globe where a header row is tight. The list
 * itself is never translated, so everyone can find their own language.
 */
export function LangMenu({ iconOnly = false, tone = "light", align = "end", className }: { iconOnly?: boolean; tone?: "light" | "night"; align?: "start" | "end"; className?: string }) {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    box.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const items = [...(box.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div ref={box} className={`lang-menu${tone === "night" ? " night" : ""}${className ? ` ${className}` : ""}`} translate="no">
      <button
        ref={button}
        type="button"
        className={`lang-btn${iconOnly ? " icon" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Language, ${current.english}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="globe" size={iconOnly ? 22 : 18} />
        {!iconOnly && <span lang={current.code}>{current.name}</span>}
      </button>
      {open && (
        <div className={`lang-pop${align === "start" ? " start" : ""}`} role="menu" aria-label="Language" onKeyDown={move}>
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={l.code === lang}
              lang={l.code}
              onClick={() => {
                setLang(l.code);
                void prepareDevice(l.code);
                setOpen(false);
                button.current?.focus();
              }}
            >
              <span className="lang-name">{l.name}</span>
              {l.code !== "en" && <span className="lang-en" lang="en">{l.english}</span>}
              {l.code === lang && <Icon name="check" size={18} className="lang-on" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** All nine languages as one quiet row, for footers. */
export function LangRow() {
  const lang = useLang();
  return (
    <div className="lang-row" role="group" aria-label="Language" translate="no">
      <Icon name="globe" size={18} />
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          aria-pressed={l.code === lang}
          lang={l.code}
          onClick={() => {
            setLang(l.code);
            void prepareDevice(l.code);
          }}
        >
          {l.name}
        </button>
      ))}
    </div>
  );
}

/** Language buttons: each in its own script; the screen changes the moment one is tapped. */
export function LangPicker({ compact = false, only }: { compact?: boolean; only?: Lang[] }) {
  const lang = useLang();
  const list = only ? LANGS.filter((l) => only.includes(l.code)) : LANGS;
  const pick = (code: Lang) => {
    setLang(code);
    void prepareDevice(code);
  };
  return (
    <div role="radiogroup" aria-label="Language" translate="no" style={{ display: "grid", gridTemplateColumns: compact ? "repeat(auto-fill, minmax(96px, 1fr))" : "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
      {list.map((l) => (
        <button
          key={l.code}
          type="button"
          role="radio"
          aria-checked={lang === l.code}
          lang={l.code}
          className="card"
          onClick={() => pick(l.code)}
          style={{
            padding: compact ? "8px 10px" : "12px 14px",
            textAlign: "left",
            display: "grid",
            gap: 2,
            fontWeight: 400,
            borderColor: lang === l.code ? "#000" : undefined,
            boxShadow: lang === l.code ? "inset 0 0 0 1px #000" : undefined
          }}
        >
          <span style={{ fontWeight: 600, fontSize: compact ? 15 : 18 }}>{l.name}</span>
          {!compact && l.code !== "en" && (
            <span className="muted" style={{ fontSize: 13 }}>
              {l.english}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** A one-tap switch to a shop's own language on its page, for people still on English. */
export function ReadIn({ lang: target }: { lang: Lang }) {
  const lang = useLang();
  const entry = LANGS.find((l) => l.code === target);
  if (!entry || target === "en") return null;
  if (lang === target) {
    return (
      <button type="button" className="chip" translate="no" onClick={() => setLang("en")}>
        English
      </button>
    );
  }
  return (
    <button
      type="button"
      className="chip"
      translate="no"
      lang={target}
      onClick={() => {
        setLang(target);
        void prepareDevice(target);
      }}
    >
      {entry.name}
    </button>
  );
}

/** A small language menu for side panels and headers. */
export function LangSelect({ style }: { style?: React.CSSProperties }) {
  const lang = useLang();
  return (
    <label className="inp" translate="no" style={{ height: 40, fontSize: 15, ...style }}>
      <span className="sr-only">Language</span>
      <select
        aria-label="Language"
        value={lang}
        onChange={(e) => {
          const next = e.target.value as Lang;
          setLang(next);
          void prepareDevice(next);
        }}
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.name}
            {l.code === "en" ? "" : `, ${l.english}`}
          </option>
        ))}
      </select>
    </label>
  );
}
