import { clsx } from "clsx";
import type { ReactNode } from "react";

/** A plain phone outline for showing a screen on the page. Content inside is live UI. */
export function PhoneFrame({ children, className, screenClassName, label, time = "9:41", tone = "light" }: { children: ReactNode; className?: string; screenClassName?: string; label?: string; time?: string; tone?: "light" | "night" }) {
  return (
    <div className={clsx("relative rounded-[46px] p-[9px]", tone === "night" ? "bg-[#2b322a] ring-1 ring-[#465045]" : "bg-ink shadow-float", className)} role={label ? "group" : undefined} aria-label={label}>
      <div className={clsx("relative flex h-full flex-col overflow-hidden rounded-[38px] bg-paper", screenClassName)}>
        <div className="flex h-9 shrink-0 items-center justify-between px-6 pt-1 text-[12px] font-semibold" aria-hidden>
          <span className="num text-[13px]">{time}</span>
          <span className="absolute left-1/2 top-2 h-6 w-24 -translate-x-1/2 rounded-full bg-ink" />
          <span className="flex items-center gap-1">
            <span className="flex items-end gap-[2px]">
              {[4, 6, 8, 10].map((h) => (
                <span key={h} className="w-[3px] rounded-[1px] bg-current" style={{ height: h }} />
              ))}
            </span>
            <span className="ml-1 h-[10px] w-[20px] rounded-[3px] border border-current p-[1px]">
              <span className="block h-full w-3/4 rounded-[1px] bg-current" />
            </span>
          </span>
        </div>
        <div className="relative min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

/** A laptop outline: a thin black bezel and a base. */
export function LaptopFrame({ children, className, label, tone = "light" }: { children: ReactNode; className?: string; label?: string; tone?: "light" | "night" }) {
  return (
    <div className={clsx("relative", className)} role={label ? "group" : undefined} aria-label={label}>
      <div className={clsx("relative overflow-hidden rounded-t-[16px] border-[10px] border-b-[14px] bg-paper", tone === "night" ? "border-[#2b322a]" : "border-ink shadow-float")}>{children}</div>
      <div className={clsx("relative mx-[-5%] h-3.5 rounded-b-[14px]", tone === "night" ? "bg-[#465045]" : "bg-[#1d211c]")}>
        <span className="absolute left-1/2 top-0 h-1.5 w-24 -translate-x-1/2 rounded-b-[6px] bg-ink" />
      </div>
    </div>
  );
}
