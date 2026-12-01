import type { CSSProperties } from "react";
import { ICONS, type IconName } from "./icons";
import { QR_PAY, QR_SHOP } from "./qr-data";

/** A line icon from the design kit. Decorative unless given a title. */
export function Icon({ name, size = 22, title, className, style }: { name: IconName; size?: number; title?: string; className?: string; style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      className={className}
      style={{ flexShrink: 0, ...style }}
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

/** The demo QR codes: the shop's link and the shop's UPI ID. */
export function Qr({ kind }: { kind: "shop" | "pay" }) {
  return <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: kind === "shop" ? QR_SHOP : QR_PAY }} />;
}
