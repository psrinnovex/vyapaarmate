"use client";

import type React from "react";
import { LANGS, type Lang } from "./langs";
import { setLang, useLang } from "./store";
import { prepareDevice } from "./watch";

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
