"use client";

import "./forms.css";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode
} from "react";
import { Icon, Inp, Seg, Sheet, Switch, Tick } from "@/ui/vm";
import { CHECKS, type Check } from "./checks";

// ---------- the form registry ----------

export interface FormValues {
  get(name: string): unknown;
  set(name: string, value: unknown): void;
  /** Tells the form a field's starting value (settings forms compare against it). */
  def?(name: string, value: unknown): void;
}

interface Entry {
  validate: () => string | null;
  show: (message: string | null) => void;
  focus: () => void;
  el: () => Element | null;
}

export interface FormController {
  values: FormValues;
  entries: React.RefObject<Map<string, Entry>>;
  /** Checks every field on screen, shows the errors and focuses the first one. */
  validateAll: () => boolean;
}

const FormCtx = createContext<FormController | null>(null);

export function useFormController(values: FormValues): FormController {
  const entries = useRef(new Map<string, Entry>());
  const validateAll = useCallback(() => {
    const list = [...entries.current.values()].filter((e) => e.el()?.isConnected);
    list.sort((a, b) => {
      const x = a.el();
      const y = b.el();
      if (!x || !y) return 0;
      return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    let first: Entry | null = null;
    for (const e of list) {
      const message = e.validate();
      e.show(message);
      if (message && !first) first = e;
    }
    first?.focus();
    return !first;
  }, []);
  return useMemo(() => ({ values, entries, validateAll }), [values, validateAll]);
}

/** A form whose answers live in this component (sheets, editors). `vals` re-renders on change. */
export function useLocalForm<T extends Record<string, unknown>>(initial: T) {
  const ref = useRef<Record<string, unknown>>(initial);
  const [vals, setVals] = useState<Record<string, unknown>>(initial);
  const values: FormValues = useMemo(
    () => ({
      get: (name) => ref.current[name],
      set: (name, value) => {
        ref.current = { ...ref.current, [name]: value };
        setVals(ref.current);
      }
    }),
    []
  );
  const form = useFormController(values);
  const reset = useCallback((next: Record<string, unknown>) => {
    ref.current = next;
    setVals(next);
  }, []);
  return { form, vals: vals as T, reset };
}

export function FormProvider({ form, children }: { form: FormController; children: ReactNode }) {
  return <FormCtx.Provider value={form}>{children}</FormCtx.Provider>;
}

export function useForm() {
  const form = useContext(FormCtx);
  if (!form) throw new Error("Form fields need a FormProvider above them.");
  return form;
}

/** Registers one field's check with the form; returns the error to show and a setter. */
function useEntry(name: string, validate: () => string | null, focus: () => void, el: () => Element | null) {
  const form = useForm();
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ validate, focus, el });
  useEffect(() => {
    latest.current = { validate, focus, el };
  });
  useEffect(() => {
    const map = form.entries.current;
    map.set(name, {
      validate: () => latest.current.validate(),
      focus: () => latest.current.focus(),
      el: () => latest.current.el(),
      show: setError
    });
    return () => {
      map.delete(name);
    };
  }, [form, name]);
  return [error, setError] as const;
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className="field-error" role="alert" id={id}>
      <Icon name="alert" size={16} />
      <span>{children}</span>
    </p>
  );
}

// ---------- fields ----------

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "style" | "prefix" | "value" | "defaultValue" | "onChange"> & {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  /** A check from CHECKS by name, or your own. */
  check?: string | Check;
  /** Extra check that can read other answers (runs after `check`). */
  also?: (value: string) => string | null;
  defaultValue?: string;
  labelStyle?: CSSProperties;
  style?: CSSProperties;
  className?: string;
  pre?: ReactNode;
  post?: ReactNode;
  /** Shown after the field when its value passes the check (a "Checked" chip). */
  validPost?: ReactNode;
  multiline?: boolean;
  rows?: number;
  transform?: "upper" | "digits" | "lower";
  onValue?: (value: string) => void;
};

export function Field({ name, label, hint, check, also, defaultValue = "", labelStyle, style, className, pre, post, validPost, multiline, rows, transform, onValue, onBlur, ...input }: FieldProps) {
  const form = useForm();
  const ref = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const raw = form.values.get(name);
  const value = raw === undefined || raw === null ? defaultValue : String(raw);
  form.values.def?.(name, defaultValue);
  const run = (v: string) => {
    const fn = typeof check === "string" ? CHECKS[check] : check;
    return fn?.(v) ?? also?.(v) ?? null;
  };
  const [error, setError] = useEntry(
    name,
    () => run(String(form.values.get(name) ?? defaultValue)),
    () => ref.current?.focus(),
    () => ref.current
  );
  const id = useId();
  const valid = !!validPost && !!value && !run(value);
  return (
    <label className="lbl" style={labelStyle}>
      {label}
      <Inp
        ref={ref}
        {...input}
        name={name}
        multiline={multiline}
        rows={rows}
        style={style}
        className={className}
        pre={pre}
        post={valid ? validPost : post}
        invalid={!!error}
        aria-describedby={error ? `${id}-e` : undefined}
        value={value}
        onChange={(event) => {
          let v = event.target.value;
          if (transform === "upper") v = v.toUpperCase();
          if (transform === "lower") v = v.toLowerCase();
          if (transform === "digits") v = v.replace(/[^\d ]/g, "");
          form.values.set(name, v);
          onValue?.(v);
          if (error) setError(run(v));
        }}
        onBlur={(event) => {
          if (event.target.value.trim()) setError(run(event.target.value));
          onBlur?.(event as React.FocusEvent<HTMLInputElement>);
        }}
      />
      {error && <FieldError id={`${id}-e`}>{error}</FieldError>}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** A choice from a short list, in the designed field box (a native select, so phones show their picker). */
export function SelectField({ name, label, options, defaultValue, labelStyle, style, hint }: { name: string; label: ReactNode; options: string[]; defaultValue: string; labelStyle?: CSSProperties; style?: CSSProperties; hint?: ReactNode }) {
  const form = useForm();
  const raw = form.values.get(name);
  form.values.def?.(name, defaultValue);
  return (
    <label className="lbl" style={labelStyle}>
      {label}
      <span className="inp select-box" style={style}>
        <select name={name} value={raw === undefined ? defaultValue : String(raw)} onChange={(e) => form.values.set(name, e.target.value)}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <Icon name="back" size={16} style={{ transform: "rotate(-90deg)", pointerEvents: "none" }} />
      </span>
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** A tick box bound to the form; `required` is the message shown when it is left empty. */
export function TickField({ name, required, children, style, defaultOn = false }: { name: string; required?: string; children: ReactNode; style?: CSSProperties; defaultOn?: boolean }) {
  const form = useForm();
  const ref = useRef<HTMLDivElement>(null);
  const raw = form.values.get(name);
  const on = raw === undefined ? defaultOn : !!raw;
  form.values.def?.(name, defaultOn);
  const [error, setError] = useEntry(
    name,
    () => (required && !(form.values.get(name) ?? defaultOn) ? required : null),
    () => ref.current?.querySelector("input")?.focus(),
    () => ref.current
  );
  return (
    <div ref={ref} style={style} data-invalid={error ? "true" : undefined} className="tick-field">
      <Tick
        name={name}
        on={on}
        onChange={(v) => {
          form.values.set(name, v);
          if (v) setError(null);
        }}
      >
        {children}
      </Tick>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

export function SwitchField({ name, label, defaultOn = false, onToggle }: { name: string; label: string; defaultOn?: boolean; onToggle?: (on: boolean) => void }) {
  const form = useForm();
  const raw = form.values.get(name);
  form.values.def?.(name, defaultOn);
  return (
    <Switch
      label={label}
      on={raw === undefined ? defaultOn : !!raw}
      onChange={(v) => {
        form.values.set(name, v);
        onToggle?.(v);
      }}
    />
  );
}

export const SEG_STYLE = {
  wrap: { display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "14px", fontSize: "15px" } as CSSProperties,
  on: { flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "700", background: "#fff" } as CSSProperties,
  off: { flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" } as CSSProperties
};

export function SegField({ name, items, label, defaultIndex = 0, style }: { name: string; items: ReactNode[]; label: string; defaultIndex?: number; style?: CSSProperties }) {
  const form = useForm();
  const raw = form.values.get(name);
  form.values.def?.(name, defaultIndex);
  return (
    <Seg
      label={label}
      items={items}
      index={raw === undefined ? defaultIndex : Number(raw)}
      onChange={(i) => form.values.set(name, i)}
      style={{ ...SEG_STYLE.wrap, ...style }}
      onStyle={SEG_STYLE.on}
      offStyle={SEG_STYLE.off}
    />
  );
}

// ---------- radio cards (plan, payment method, audience, ring sound, language) ----------

export interface Choice {
  value: string;
  title: ReactNode;
  sub?: ReactNode;
  after?: ReactNode;
}

function moveFocus(event: KeyboardEvent<HTMLElement>, count: number, index: number, pick: (i: number) => void) {
  const next = event.key === "ArrowDown" || event.key === "ArrowRight" ? index + 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? index - 1 : null;
  if (next === null) return;
  event.preventDefault();
  pick((next + count) % count);
}

/**
 * Radio cards as drawn in the boards: the chosen one is a black-edged slip with a filled dot, the
 * others plain cards with an empty ring. Arrow keys move the choice, like native radio buttons.
 */
export function ChoiceCards({
  name,
  label,
  options,
  defaultValue,
  gap = "8px",
  firstMargin = "12px",
  onPick,
  required
}: {
  name: string;
  label: string;
  options: Choice[];
  defaultValue?: string;
  gap?: string;
  firstMargin?: string;
  onPick?: (value: string) => void;
  required?: string;
}) {
  const form = useForm();
  const raw = form.values.get(name);
  const value = raw === undefined ? defaultValue : String(raw);
  form.values.def?.(name, defaultValue);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useEntry(
    name,
    () => (required && !form.values.get(name) && !defaultValue ? required : null),
    () => refs.current[0]?.focus(),
    () => box.current
  );
  const pick = (i: number, focus = true) => {
    const v = options[i].value;
    form.values.set(name, v);
    onPick?.(v);
    setError(null);
    if (focus) refs.current[i]?.focus();
  };
  const active = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div ref={box} role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={i === active ? 0 : -1}
            className={`choice ${on ? "slip" : "card"}`}
            style={{ width: "100%", padding: "12px 14px", marginTop: i === 0 ? firstMargin : gap, display: "flex", gap: "12px", alignItems: "center", font: "inherit", color: "inherit", textAlign: "left" }}
            onClick={() => pick(i, false)}
            onKeyDown={(event) => moveFocus(event, options.length, i, pick)}
          >
            <span className={`ring${on ? " on" : ""}`} aria-hidden>
              <span />
            </span>
            <span style={{ flex: "1", lineHeight: "1.35" }}>
              {o.title}
              {o.sub && (
                <>
                  <br />
                  <span className="muted" style={{ fontSize: "14px" }}>
                    {o.sub}
                  </span>
                </>
              )}
            </span>
            {o.after}
          </button>
        );
      })}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

/** Plain radio rows (B04 GST type): a grey ring, or a thick green ring when chosen. */
export function RadioRows({ name, label, options, defaultValue, onPick }: { name: string; label: string; options: { value: string; label: ReactNode }[]; defaultValue: string; onPick?: (v: string) => void }) {
  const form = useForm();
  const raw = form.values.get(name);
  const value = raw === undefined ? defaultValue : String(raw);
  form.values.def?.(name, defaultValue);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const pick = (i: number, focus = true) => {
    form.values.set(name, options[i].value);
    onPick?.(options[i].value);
    if (focus) refs.current[i]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "grid", gap: "6px", fontWeight: "400" }}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className="radio-row"
            style={{ display: "flex", gap: "10px", alignItems: "center", font: "inherit", color: "inherit", textAlign: "left", padding: "4px 0" }}
            onClick={() => pick(i, false)}
            onKeyDown={(event) => moveFocus(event, options.length, i, pick)}
          >
            <span style={{ width: "20px", height: "20px", borderRadius: "50%", border: on ? "6px solid #06702a" : "2px solid #5b6259", flexShrink: 0, transition: "border-width var(--t2) var(--spring)" }} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------- leaving with unsaved changes ----------

/**
 * While `dirty`, links that leave the page (including the side menu) ask first, and closing or
 * reloading the tab shows the browser's own warning.
 */
export function LeaveGuard({ dirty, onSave, count }: { dirty: boolean; onSave: () => boolean; count: number }) {
  const router = useRouter();
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const a = (event.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.closest(".sheet-panel")) return;
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setTo(url.pathname + url.search);
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty]);
  const go = () => {
    const href = to;
    setTo(null);
    if (href) window.setTimeout(() => router.push(href), 0);
  };
  return (
    <Sheet open={!!to} onClose={() => setTo(null)} label="Unsaved changes" dialog>
      <p className="d" style={{ fontSize: "26px" }}>
        Leave without saving?
      </p>
      <p style={{ fontSize: "15px", marginTop: "8px" }}>
        You changed {count === 1 ? "one thing" : `${count} things`} on this page. If you leave now, {count === 1 ? "it goes" : "they go"} back to what was saved.
      </p>
      <div style={{ display: "grid", gap: "8px", marginTop: "18px" }}>
        <button
          type="button"
          className="btn signal lg"
          data-autofocus
          onClick={() => {
            if (onSave()) go();
            else setTo(null);
          }}
        >
          Save and leave
        </button>
        <button type="button" className="btn out" onClick={go}>
          Leave without saving
        </button>
        <button type="button" className="btn ghost" onClick={() => setTo(null)}>
          Keep editing
        </button>
      </div>
    </Sheet>
  );
}
