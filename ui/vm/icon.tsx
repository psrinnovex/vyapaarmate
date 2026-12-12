import type { CSSProperties } from "react";
import { ICONS, type IconName } from "./icons";
import QRCode from "qrcode";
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
/** A QR code: the demo drawings, or a real code for `value` (a shop link, a UPI payment link). */
export function Qr({ kind, value }: { kind: "shop" | "pay"; value?: string }) {
  const svg = value ? qrSvg(value) : kind === "shop" ? QR_SHOP : QR_PAY;
  return <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function qrSvg(value: string) {
  const code = QRCode.create(value, { errorCorrectionLevel: "M" });
  const size = code.modules.size;
  let path = "";
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (code.modules.data[y * size + x]) path += `M${x + 2} ${y + 2}h1v1h-1z`;
  const box = size + 4;
  return `<svg viewBox="0 0 ${box} ${box}" shape-rendering="crispEdges" role="img" aria-label="QR code" style="display: block; width: 100%; height: 100%; background: #fff"><path d="${path}" fill="#000"/></svg>`;
}
