import Link from "next/link";
import { clsx } from "clsx";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";

export type ButtonTone = "signal" | "ink" | "outline" | "ghost" | "danger" | "night";
export type ButtonSize = "lg" | "md" | "sm" | "xs";

const tones: Record<ButtonTone, string> = {
  signal: "bg-signal text-ink shadow-press hover:bg-[#25d82d] active:shadow-none",
  ink: "bg-ink text-paper hover:bg-[#1c1f1b]",
  outline: "border-2 border-ink text-ink hover:bg-counter",
  ghost: "text-ink hover:bg-counter",
  danger: "bg-alert text-paper hover:bg-[#a81919]",
  night: "border-2 border-paper/80 text-paper hover:bg-paper hover:text-ink"
};

const sizes: Record<ButtonSize, string> = {
  lg: "min-h-14 px-6 text-[18px] gap-2.5 rounded-[10px]",
  md: "min-h-12 px-5 text-[16px] gap-2 rounded-[8px]",
  sm: "min-h-10 px-4 text-[15px] gap-2 rounded-control",
  xs: "min-h-8 px-3 text-[14px] gap-1.5 rounded-control"
};

export function buttonClass(tone: ButtonTone = "signal", size: ButtonSize = "md", className?: string) {
  return clsx(
    "inline-flex select-none items-center justify-center whitespace-nowrap font-display font-semibold [font-stretch:100%] leading-none transition-[background-color,color,transform,box-shadow] duration-150 ease-out active:translate-y-px disabled:pointer-events-none disabled:opacity-45 cursor-pointer",
    tones[tone],
    sizes[size],
    className
  );
}

type Common = { tone?: ButtonTone; size?: ButtonSize; icon?: ReactNode; trailing?: ReactNode; busy?: boolean };

export function Button({ tone, size, icon, trailing, busy, className, children, type = "button", disabled, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={buttonClass(tone, size, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy ? <span className="size-4 animate-spin-slow rounded-full border-2 border-current border-r-transparent" aria-hidden /> : icon}
      {children}
      {trailing}
    </button>
  );
}

export function ButtonLink({ tone, size, icon, trailing, className, children, ...rest }: Common & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(tone, size, className)} {...rest}>
      {icon}
      {children}
      {trailing}
    </Link>
  );
}

/** Square icon button; `label` is read out by screen readers and shown as a tooltip. */
export function IconButton({ label, children, className, tone = "ghost", ...rest }: { label: string; tone?: "ghost" | "outline" | "night" } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control transition-colors duration-150",
        tone === "ghost" && "text-ink hover:bg-counter",
        tone === "outline" && "border border-rule text-ink hover:border-ink",
        tone === "night" && "text-paper hover:bg-night-raised",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
