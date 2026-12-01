import { clsx } from "clsx";
import QRCode from "qrcode";

/** VyapaarMate mark and wordmark. */
export function Logo({ tone = "light", className, compact }: { tone?: "light" | "night"; className?: string; compact?: boolean }) {
  return (
    <span className={clsx("inline-flex items-center gap-2", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={tone === "night" ? "/brand/mark-on-dark.webp" : "/brand/mark-on-light.webp"} alt="" width={36} height={36} className="size-9 shrink-0" />
      {!compact && (
        <span className={clsx("font-display text-[22px] font-bold leading-none tracking-[-0.01em] [font-stretch:110%]", tone === "night" ? "text-paper" : "text-ink")}>
          VyapaarMate
        </span>
      )}
    </span>
  );
}

const scriptLang = { te: "te", kn: "kn", hi: "hi" } as const;

/** A shop's bilingual name board, the way it hangs over the counter. */
export function Signboard({
  name,
  local,
  script,
  size = "md",
  className,
  showLocal = true
}: {
  name: string;
  local: string;
  script: "te" | "kn" | "hi";
  size?: "sm" | "md" | "lg";
  className?: string;
  showLocal?: boolean;
}) {
  return (
    <div className={clsx("relative inline-grid rounded-[10px] bg-ink text-paper", size === "sm" ? "gap-0.5 px-3 py-2" : size === "md" ? "gap-1 px-4 py-3" : "gap-1.5 px-6 py-5", className)}>
      {showLocal && local && (
        <span lang={scriptLang[script]} className={clsx("sign leading-[1.15] text-signal", size === "sm" ? "text-[15px]" : size === "md" ? "text-[21px]" : "text-[34px]")}>
          {local}
        </span>
      )}
      <span className={clsx("font-display font-bold leading-none [font-stretch:114%]", size === "sm" ? "text-[14px]" : size === "md" ? "text-[19px]" : "text-[30px]")}>{name}</span>
      <span className="pointer-events-none absolute inset-x-2 -bottom-1.5 h-1.5 rounded-b-[6px] bg-[#1d211c]" aria-hidden />
    </div>
  );
}

const qrCache = new Map<string, { d: string; box: number }>();

function qrPath(value: string) {
  const hit = qrCache.get(value);
  if (hit) return hit;
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  let d = "";
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) if (qr.modules.get(row, col)) d += `M${col + 2},${row + 2}h1v1h-1z`;
  }
  const result = { d, box: size + 4 };
  qrCache.set(value, result);
  return result;
}

/** A real, scannable QR code drawn as SVG. */
export function QrCode({ value, className, label }: { value: string; className?: string; label: string }) {
  const path = qrPath(value);
  return (
    <svg viewBox={`0 0 ${path.box} ${path.box}`} className={clsx("block bg-paper", className)} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={path.d} fill="#000" />
    </svg>
  );
}

/** The acrylic QR standee every Indian counter has, holding the shop's own order link. */
export function Standee({ shop, url, note, className }: { shop: string; url: string; note?: string; className?: string }) {
  return (
    <figure className={clsx("relative grid w-[248px] justify-items-center rounded-t-[64px] rounded-b-[18px] border-[3px] border-ink bg-paper px-6 pb-5 pt-7 shadow-float", className)}>
      <span className="font-display text-[15px] font-semibold text-smoke [font-stretch:100%]">Scan to order from</span>
      <span className="mt-1 text-center font-display text-[24px] font-bold leading-tight [font-stretch:110%]">{shop}</span>
      <QrCode value={url} label={`QR code for ${shop}'s order link`} className="mt-4 size-[176px]" />
      <figcaption className="mt-3 text-center text-[13px] leading-snug text-smoke">{note ?? "Opens the shop's menu. Pay by any UPI app."}</figcaption>
      <span className="absolute -bottom-3 left-1/2 h-3 w-28 -translate-x-1/2 rounded-b-[8px] bg-ink" aria-hidden />
    </figure>
  );
}
