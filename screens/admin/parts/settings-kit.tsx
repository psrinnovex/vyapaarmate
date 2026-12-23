"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { time } from "@/features/sync/format";
import type { ConsoleSettings } from "@/server/admin/settings";
import { Inp, toast } from "@/ui/vm";
import { dm } from "./kit";

/** The pieces the Settings page (A20) is made of: a card with its facts, and one form in a sheet. */

export type Edit = ConsoleSettings["edit"];

export function Fact({ k, v, tone }: { k: string; v: ReactNode; tone?: "muted" | "bad" }) {
  return (
    <div className="set-fact">
      <dt className="muted">{k}</dt>
      <dd className={tone === "muted" ? "muted" : undefined} style={tone === "bad" ? { color: "#c21f1f" } : undefined}>{v}</dd>
    </div>
  );
}

export function Card({ id, title, note, action, changed, children }: { id: string; title: string; note?: ReactNode; action?: ReactNode; changed?: { at: number; by: string }; children: ReactNode }) {
  return (
    <section id={id} className="card set-card" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`} className="d">{title}</h2>
        {action}
      </header>
      {note && <p className="muted set-note">{note}</p>}
      {children}
      {changed && <p className="hint" style={{ marginTop: 12 }}>Last changed by {changed.by}, {dm(changed.at)} at {time(changed.at)}</p>}
    </section>
  );
}

export const EditButton = ({ onClick, children = "Edit", label, danger }: { onClick: () => void; children?: ReactNode; label?: string; danger?: boolean }) => (
  <button type="button" className={`btn ${danger ? "ghost" : "out"} sm`} aria-label={label} onClick={onClick}>
    {children}
  </button>
);

export function Field({ label, hint, value, onChange, ...input }: { label: string; hint?: ReactNode; value: string; onChange: (value: string) => void } & Omit<Parameters<typeof Inp>[0], "onChange" | "value" | "ref">) {
  return (
    <label className="lbl">
      {label}
      <Inp {...input} value={value} onChange={(e) => onChange((e.target as HTMLInputElement).value)} style={input.multiline ? { minHeight: 72 } : { height: 48 }} />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** One form in a sheet. `code` asks for a fresh authenticator code; the server's answer shows above the buttons. */
export function Form({ title, lead, save, danger, code, problem, onSave, onClose, children }: { title: string; lead?: ReactNode; save: string; danger?: boolean; code?: boolean; problem?: string | null; onSave: (code: string) => Promise<void>; onClose: () => void; children?: ReactNode }) {
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (problem) return setError(problem);
    if (code && digits.length !== 6) return setError("Enter the 6-digit code from your authenticator app");
    setBusy(true);
    setError(null);
    try {
      await onSave(digits);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setDigits("");
      setBusy(false);
    }
  };
  return (
    <form data-form className="set-form" onSubmit={submit} onChange={() => error && setError(null)} noValidate>
      <p className="d" style={{ fontSize: 26 }}>{title}</p>
      {lead && <p className="muted" style={{ fontSize: 15, lineHeight: 1.5 }}>{lead}</p>}
      {children}
      {code && (
        <Field
          label="Code from your authenticator app"
          hint="Every Admin gets an email about this change"
          value={digits}
          onChange={(v) => setDigits(v.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="6 digits"
        />
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="set-buttons">
        <button type="button" className="btn out" onClick={onClose}>Cancel</button>
        <button type="submit" className={`btn ${danger ? "danger" : "signal"}`} data-submit disabled={busy}>{busy ? "Saving" : save}</button>
      </div>
    </form>
  );
}

export type Send = (change: Record<string, unknown>, done: string) => Promise<void>;
export interface FormProps {
  edit: Edit;
  send: Send;
  onClose: () => void;
}

/** An address or token to paste somewhere else. */
export function Copy({ text }: { text: string }) {
  return (
    <button type="button" className="set-copy" onClick={() => void navigator.clipboard.writeText(text).then(() => toast("Copied", { tone: "ok" }), () => toast("Copy it by hand", { tone: "info" }))}>
      Copy
    </button>
  );
}
