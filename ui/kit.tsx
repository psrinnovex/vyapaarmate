"use client";

import { clsx } from "clsx";
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { inr } from "@/features/sync/format";
import type { FoodType, OrderStatus, PaymentStatus, PayMethod } from "@/features/sync/model";

// ---------- Live status ----------

export type LiveState = "live" | "syncing" | "offline" | "connecting";

/** The soundbox dot: a ring pulses out while data is live. */
export function LiveDot({ state = "live", className, tone = "light" }: { state?: LiveState; className?: string; tone?: "light" | "night" }) {
  const color = state === "offline" ? (tone === "night" ? "bg-night-muted" : "bg-smoke") : state === "connecting" ? "bg-pending" : "bg-signal";
  return (
    <span className={clsx("relative inline-flex size-2.5 shrink-0", className)} aria-hidden>
      {state === "live" && <span className="absolute inset-0 rounded-full bg-signal animate-sound-ring" />}
      {state === "syncing" && <span className="absolute -inset-1 rounded-full border-2 border-signal border-r-transparent animate-spin-slow" />}
      <span className={clsx("relative inline-flex size-2.5 rounded-full", color)} />
    </span>
  );
}

export function syncWords(state: LiveState, pending: number) {
  if (state === "offline") return pending ? `Offline. ${pending} ${pending === 1 ? "change" : "changes"} saved on this device` : "Offline. Changes will be saved here";
  if (state === "syncing") return "Back online, syncing";
  if (state === "connecting") return "Connecting";
  return pending ? "Sending your change" : "Live";
}

// ---------- Numbers ----------

export function Money({ paise, className }: { paise: number; className?: string }) {
  return <span className={clsx("num", className)}>{inr(paise)}</span>;
}

// ---------- Chips ----------

type Tone = "neutral" | "pending" | "alert" | "info" | "done" | "ink";
const toneClass: Record<Tone, string> = {
  neutral: "bg-counter text-ink",
  pending: "bg-pending-wash text-pending",
  alert: "bg-alert-wash text-alert",
  info: "bg-info-wash text-info",
  done: "bg-done-wash text-done",
  ink: "bg-ink text-paper"
};

export function Chip({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold leading-none", toneClass[tone], className)}>
      {children}
    </span>
  );
}

export const statusTone: Record<OrderStatus, Tone> = {
  NEW: "info",
  ACCEPTED: "pending",
  PREPARING: "pending",
  READY: "done",
  DELIVERED: "neutral",
  CANCELLED: "alert"
};

export function PayChip({ pay, method }: { pay: PaymentStatus; method: PayMethod }) {
  if (pay === "COMPLETED") return <Chip tone="done">Paid {method === "UPI" ? "by UPI" : "in cash"}</Chip>;
  if (pay === "REFUNDED") return <Chip tone="alert">Refunded</Chip>;
  if (pay === "FAILED") return <Chip tone="alert">Payment failed</Chip>;
  return <Chip tone="pending">{method === "CASH" ? "Cash due" : "UPI pending"}</Chip>;
}

/** FSSAI marks: green dot in a square for veg, red triangle for non-veg, amber triangle for egg (egg counts as non-veg). */
export function FoodMark({ food, className }: { food?: FoodType; className?: string }) {
  if (!food) return null;
  const veg = food === "VEG";
  const label = veg ? "Vegetarian" : food === "EGG" ? "Contains egg" : "Non-vegetarian";
  return (
    <span role="img" aria-label={label} title={label} className={clsx("inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]", veg ? "border-[#0f8a2c]" : food === "EGG" ? "border-[#b7791f]" : "border-[#c62828]", className)}>
      {veg ? <span className="size-2 rounded-full bg-[#0f8a2c]" /> : <span className={clsx("size-0 border-x-[4.5px] border-b-[8px] border-x-transparent", food === "EGG" ? "border-b-[#b7791f]" : "border-b-[#c62828]")} />}
    </span>
  );
}

// ---------- Form fields ----------

export function Field({ label, hint, error, children, className, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={clsx("grid gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[15px] font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[14px] font-medium text-alert" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[14px] text-smoke">{hint}</p>
      ) : null}
    </div>
  );
}

const control =
  "w-full rounded-control border border-rule bg-paper px-3.5 text-[16px] text-ink placeholder:text-[#7c847a] transition-[border-color,box-shadow] duration-150 hover:border-[#b9c0b5] focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/15 disabled:bg-counter";

export function TextInput({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={clsx(control, "h-12", invalid && "border-alert", className)} aria-invalid={invalid || undefined} {...rest} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={clsx(control, "min-h-24 py-3 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={clsx(control, "h-12 appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-10", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...rest}>
      {children}
    </select>
  );
}

export function Check({ checked, onChange, children, className, required }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; className?: string; required?: boolean }) {
  const id = useId();
  return (
    <div className={clsx("flex items-start gap-3", className)}>
      <input id={id} type="checkbox" checked={checked} required={required} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[#06702a]" />
      <label htmlFor={id} className="cursor-pointer text-[15px] leading-snug text-ink">
        {children}
      </label>
    </div>
  );
}

/** An on/off switch. The visible label is the accessible name. */
export function Switch({ checked, onChange, label, hideLabel, disabled, tone = "light", className }: { checked: boolean; onChange: (checked: boolean) => void; label: string; hideLabel?: boolean; disabled?: boolean; tone?: "light" | "night"; className?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={hideLabel ? label : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx("group inline-flex min-h-11 cursor-pointer items-center gap-3 disabled:cursor-not-allowed disabled:opacity-50", className)}
    >
      <span
        className={clsx(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 transition-colors duration-200",
          checked ? "border-ink bg-signal" : tone === "night" ? "border-night-muted bg-night-raised" : "border-[#7c847a] bg-counter"
        )}
      >
        <span className={clsx("absolute size-5 rounded-full shadow-sm transition-transform duration-200 ease-out", checked ? "translate-x-[22px] bg-ink" : tone === "night" ? "translate-x-0.5 bg-night-muted" : "translate-x-0.5 bg-[#5b6259]")} />
      </span>
      {!hideLabel && <span className={clsx("text-left text-[15px] font-medium", tone === "night" ? "text-paper" : "text-ink")}>{label}</span>}
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, className, size = "md" }: { value: T; onChange: (value: T) => void; options: { value: T; label: ReactNode; count?: number }[]; label: string; className?: string; size?: "md" | "sm" }) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx("inline-flex rounded-[10px] bg-counter p-1", className)}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={clsx(
              "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] font-display font-semibold [font-stretch:100%] transition-colors duration-150",
              size === "md" ? "min-h-10 px-3.5 text-[15px]" : "min-h-8 px-2.5 text-[14px]",
              on ? "bg-paper text-ink shadow-lift" : "text-smoke hover:text-ink"
            )}
          >
            {option.label}
            {option.count !== undefined && <span className={clsx("num rounded-full px-1.5 text-[13px]", on ? "bg-ink text-paper" : "bg-paper/70 text-ink")}>{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 50, label }: { value: number; onChange: (value: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="inline-flex h-10 items-center rounded-control border-2 border-ink bg-paper" role="group" aria-label={label}>
      <button type="button" className="flex h-full w-10 cursor-pointer items-center justify-center text-[20px] font-semibold leading-none disabled:opacity-30" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`One less ${label}`}>
        −
      </button>
      <span className="num min-w-7 text-center text-[18px]" aria-live="polite">
        {value}
      </span>
      <button type="button" className="flex h-full w-10 cursor-pointer items-center justify-center text-[20px] font-semibold leading-none disabled:opacity-30" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`One more ${label}`}>
        +
      </button>
    </div>
  );
}

// ---------- Layout bits ----------

export function Empty({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={clsx("grid justify-items-start gap-3 rounded-card border border-dashed border-[#c4cbc1] px-5 py-8", className)}>
      <p className="font-display text-[22px] font-bold [font-stretch:108%]">{title}</p>
      {children && <div className="max-w-md text-[16px] text-smoke">{children}</div>}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-card bg-counter", className)} aria-hidden />;
}
