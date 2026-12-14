"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes
} from "react";

/** A design link that does something on the page instead of going somewhere. */
export function Act({ onClick, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      {...rest}
      href="#"
      role={rest.role ?? "button"}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      onKeyDown={(event) => {
        if (event.key === " ") {
          event.preventDefault();
          event.currentTarget.click();
        }
        rest.onKeyDown?.(event);
      }}
    >
      {children}
    </a>
  );
}

type InpProps = Omit<InputHTMLAttributes<HTMLInputElement>, "style" | "prefix"> & {
  style?: CSSProperties;
  className?: string;
  pre?: ReactNode;
  post?: ReactNode;
  multiline?: boolean;
  invalid?: boolean;
  rows?: number;
};

/** A text field inside the designed box. Adornments (icons, +91, buttons) sit before and after. */
export const Inp = forwardRef<HTMLInputElement | HTMLTextAreaElement, InpProps>(function Inp(
  { style, className, pre, post, multiline, invalid, rows, ...input },
  ref
) {
  const boxStyle: CSSProperties = multiline ? { height: "auto", minHeight: (style?.height as string) ?? 96, alignItems: "stretch", ...style } : { ...style };
  if (multiline) delete boxStyle.height;
  return (
    <span className={`inp${className ? ` ${className}` : ""}`} style={boxStyle} data-invalid={invalid ? "true" : undefined}>
      {pre}
      {multiline ? (
        <textarea
          ref={ref as React.Ref<HTMLTextAreaElement>}
          rows={rows ?? 3}
          aria-invalid={invalid || undefined}
          {...(input as TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      ) : (
        <input ref={ref as React.Ref<HTMLInputElement>} aria-invalid={invalid || undefined} {...input} />
      )}
      {post}
    </span>
  );
});

/** On/off switch. Space or Enter toggles; the knob springs across. */
export function Switch({
  defaultOn = false,
  on,
  onChange,
  label,
  disabled
}: {
  defaultOn?: boolean;
  on?: boolean;
  onChange?: (on: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  const [inner, setInner] = useState(defaultOn);
  const value = on ?? inner;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={disabled}
      className={`sw${value ? " on" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        const next = !value;
        setInner(next);
        onChange?.(next);
      }}
    />
  );
}

/** A tick box with its words. */
export function Tick({
  defaultOn = false,
  on,
  onChange,
  children,
  style,
  name
}: {
  defaultOn?: boolean;
  on?: boolean;
  onChange?: (on: boolean) => void;
  children?: ReactNode;
  style?: CSSProperties;
  name?: string;
}) {
  const [inner, setInner] = useState(defaultOn);
  const value = on ?? inner;
  return (
    <label className="tick" style={style}>
      <input
        type="checkbox"
        name={name}
        className="sr-only"
        checked={value}
        onChange={(event) => {
          setInner(event.target.checked);
          onChange?.(event.target.checked);
        }}
      />
      <span className={`box${value ? " on" : ""}`} aria-hidden />
      <span>{children}</span>
    </label>
  );
}

/**
 * One-time code boxes. Digits move focus forward, Backspace moves back, arrows move, and pasting
 * a whole code fills every box. Calls onComplete once all boxes hold a digit.
 */
export function Otp({
  length = 6,
  defaultValue = "",
  height = 56,
  fontSize = 28,
  label = "Code",
  style,
  error,
  onComplete,
  onChange
}: {
  length?: number;
  defaultValue?: string;
  height?: number;
  fontSize?: number;
  label?: string;
  style?: CSSProperties;
  error?: boolean;
  onComplete?: (code: string) => void;
  onChange?: (code: string) => void;
}) {
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length }, (_, i) => defaultValue[i] ?? ""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const lastCompleted = useRef<string | null>(null);

  const update = useCallback(
    (next: string[]) => {
      setDigits(next);
      const code = next.join("");
      onChange?.(code);
      if (code.length === length && !next.includes("")) {
        // A full code checks once; pasting or typing a different full code checks again.
        if (lastCompleted.current !== code) {
          lastCompleted.current = code;
          onComplete?.(code);
        }
      } else {
        lastCompleted.current = null;
      }
    },
    [length, onChange, onComplete]
  );

  const focus = (i: number) => {
    const el = refs.current[Math.max(0, Math.min(length - 1, i))];
    el?.focus();
    el?.select();
  };

  const fill = (start: number, text: string) => {
    const clean = text.replace(/\D/g, "").slice(0, length - start);
    if (!clean) return;
    const next = [...digits];
    for (let i = 0; i < clean.length; i++) next[start + i] = clean[i];
    update(next);
    focus(start + clean.length);
  };

  const onKey = (i: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...digits];
      if (next[i]) next[i] = "";
      else if (i > 0) {
        next[i - 1] = "";
        focus(i - 1);
      }
      update(next);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focus(i - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focus(i + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focus(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focus(length - 1);
    }
  };

  const groupId = useId();
  return (
    <div
      role="group"
      aria-label={label}
      aria-describedby={groupId}
      className="otp"
      data-error={error ? "true" : undefined}
      style={{ display: "grid", gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))`, gap: 8, ...style }}
    >
      <span id={groupId} className="sr-only">
        Type or paste the {length}-digit code.
      </span>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={`otp-cell num${d ? " filled" : ""}`}
          style={{ height, fontSize }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          enterKeyHint={i === length - 1 ? "done" : "next"}
          aria-label={`Digit ${i + 1} of ${length}`}
          maxLength={length}
          value={d}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={onKey(i)}
          onPaste={(event) => {
            event.preventDefault();
            fill(i, event.clipboardData.getData("text"));
          }}
          onChange={(event) => {
            const value = event.target.value.replace(/\D/g, "");
            if (value.length > 1) fill(i, value);
            else if (value.length === 1) {
              const next = [...digits];
              next[i] = value;
              update(next);
              focus(i + 1);
            }
          }}
        />
      ))}
    </div>
  );
}

/** A segmented choice. Arrow keys move between options, like native radio buttons. */
/** The standard look for Seg: a grey track with the chosen option on a white tile. */
export const SEG_STYLE = {
  style: { display: "flex", padding: 4, background: "#f2f4f0", borderRadius: 10 } as CSSProperties,
  onStyle: { flex: 1, textAlign: "center", padding: "8px 10px", borderRadius: 7, fontWeight: 600, background: "#fff", color: "#000", boxShadow: "0 1px 2px rgba(0,0,0,.08)" } as CSSProperties,
  offStyle: { flex: 1, textAlign: "center", padding: "8px 10px", borderRadius: 7, fontWeight: 500, background: "transparent", color: "#3d443b" } as CSSProperties
};

export function Seg({
  items,
  defaultIndex = 0,
  index,
  onChange,
  label,
  style,
  onStyle,
  offStyle
}: {
  items: ReactNode[];
  defaultIndex?: number;
  index?: number;
  onChange?: (index: number) => void;
  label?: string;
  style?: CSSProperties;
  onStyle?: CSSProperties;
  offStyle?: CSSProperties;
}) {
  const [inner, setInner] = useState(defaultIndex);
  const value = index ?? inner;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const choose = (i: number, move = false) => {
    const next = (i + items.length) % items.length;
    setInner(next);
    onChange?.(next);
    if (move) refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} style={style}>
      {items.map((item, i) => (
        <button
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === value}
          tabIndex={i === value || (value < 0 && i === 0) ? 0 : -1}
          className="seg-item"
          style={{ border: 0, cursor: "pointer", font: "inherit", ...(i === value ? onStyle : offStyle) }}
          onClick={() => choose(i)}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowDown") {
              event.preventDefault();
              choose(i + 1, true);
            } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
              event.preventDefault();
              choose(i - 1, true);
            }
          }}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

/** A row of filter chips; one is on at a time. */
export function ChipFilter({
  items,
  defaultIndex = 0,
  index,
  onChange,
  style,
  label = "Filter"
}: {
  items: { label: string; tone?: string }[];
  defaultIndex?: number;
  index?: number;
  onChange?: (index: number) => void;
  style?: CSSProperties;
  label?: string;
}) {
  const [inner, setInner] = useState(defaultIndex);
  const value = index ?? inner;
  return (
    <div role="toolbar" aria-label={label} style={style}>
      {items.map((item, i) => (
        <button
          key={item.label}
          type="button"
          aria-pressed={i === value}
          className={`chip${i === value ? " ink" : item.tone ? ` ${item.tone}` : ""}`}
          onClick={() => {
            setInner(i);
            onChange?.(i);
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Counts up to a number the first time it scrolls into view (design: numbers arrive, they don't fade). */
export function CountUp({ to, prefix = "", suffix = "", decimals = 0, ms = 900, className, style }: { to: number; prefix?: string; suffix?: string; decimals?: number; ms?: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setValue(0);
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / ms);
          const eased = 1 - Math.pow(1 - t, 3);
          setValue(to * eased);
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, ms]);
  const text = value.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <span ref={ref} className={className} style={style}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}

/** Marks children to rise in once when they scroll into view. Use for things that arrive, not for every section. */
export function Reveal({ children, delay = 0, as: Tag = "div", className, style }: { children: ReactNode; delay?: number; as?: "div" | "section" | "li" | "span"; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.dataset.reveal = "in";
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.dataset.reveal = "in";
          io.disconnect();
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -8% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const Any = Tag as "div";
  return (
    <Any ref={ref as React.Ref<HTMLDivElement>} data-reveal="" className={className} style={{ transitionDelay: delay ? `${delay}ms` : undefined, ...style }}>
      {children}
    </Any>
  );
}
