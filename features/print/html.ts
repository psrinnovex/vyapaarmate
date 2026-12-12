import { qrSvg } from "@/ui/vm/icon";
import type { Paper, PrintDoc, PrintLine } from "./receipt";

/**
 * A print document as a complete HTML page, sized for its paper: 58 mm and 80 mm thermal rolls
 * (the page is as long as the bill) or A4. Black on white only, no backgrounds, so it prints the
 * same on a thermal head, a laser printer or Save as PDF.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Printable width of each paper, in millimetres. */
export const PRINT_WIDTH: Record<Paper, number> = { "58": 48, "80": 72, a4: 180 };

function line(l: PrintLine, paper: Paper): string {
  const big = (size?: number) => (size === 3 ? " s3" : size === 2 ? " s2" : "");
  switch (l.t) {
    case "text":
      return `<p class="${[l.align ?? "left", l.bold ? "b" : "", l.muted ? "m" : ""].join(" ")}${big(l.size)}"${l.lang ? ` lang="${esc(l.lang)}"` : ""}>${esc(l.text)}</p>`;
    case "row":
      return `<p class="row${l.bold ? " b" : ""}${big(l.size)}"><span>${esc(l.left)}</span><span class="r">${esc(l.right)}</span></p>`;
    case "rule":
      return `<hr class="${l.heavy ? "heavy" : ""}">`;
    case "gap":
      return `<div style="height:${(l.size ?? 1) * 2}mm"></div>`;
    case "qr":
      return `<div class="qr" style="width:${paper === "a4" ? 36 : paper === "80" ? 40 : 34}mm">${qrSvg(l.value)}</div>${l.caption ? `<p class="center m">${esc(l.caption)}</p>` : ""}`;
    case "items": {
      const head = l.prices
        ? `<tr><th class="name">Item</th><th>Qty</th>${paper === "58" ? "" : "<th>Rate</th>"}<th>Amount</th></tr>`
        : `<tr><th>Qty</th><th class="name">Item</th></tr>`;
      const rows = l.rows
        .map((r) =>
          l.prices
            ? `<tr><td class="name">${esc(r.name)}</td><td>${r.qty}</td>${paper === "58" ? "" : `<td>${esc(r.rate)}</td>`}<td>${esc(r.amount)}</td></tr>`
            : `<tr class="kot"><td>${r.qty} x</td><td class="name">${esc(r.name)}</td></tr>`
        )
        .join("");
      return `<table>${head}${rows}</table>`;
    }
  }
}

export function toHtml(doc: PrintDoc, paper: Paper): string {
  const width = PRINT_WIDTH[paper];
  const base = paper === "a4" ? 11 : paper === "80" ? 9.5 : 8.5;
  const page = paper === "a4" ? "size: A4; margin: 15mm;" : `size: ${paper}mm auto; margin: 0;`;
  const css = `
@page { ${page} }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { width: ${width}mm; margin: ${paper === "a4" ? "0 auto" : "0 auto"}; padding: ${paper === "a4" ? "0" : "2mm 0 6mm"}; font: ${base}pt/1.3 "Instrument Sans", Arial, "Nirmala UI", "Noto Sans", "Noto Sans Telugu", "Noto Sans Devanagari", "Noto Sans Kannada", "Noto Sans Tamil", sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
p { margin: 0 0 0.6mm; overflow-wrap: anywhere; }
.center { text-align: center; } .right { text-align: right; } .left { text-align: left; }
.b { font-weight: 700; } .m { color: #333; }
.s2 { font-size: ${base * 1.45}pt; line-height: 1.2; } .s3 { font-size: ${base * 3.2}pt; line-height: 1.05; }
.row { display: flex; justify-content: space-between; gap: 2mm; } .row .r { text-align: right; white-space: nowrap; }
hr { border: 0; border-top: 0.3mm dashed #000; margin: 1.4mm 0; } hr.heavy { border-top: 0.5mm solid #000; }
table { width: 100%; border-collapse: collapse; }
th { font-weight: 700; text-align: right; border-bottom: 0.3mm solid #000; padding: 0.6mm 0 0.6mm 1.5mm; }
td { text-align: right; vertical-align: top; padding: 0.6mm 0 0.6mm 1.5mm; white-space: nowrap; }
th.name, td.name { text-align: left; padding-left: 0; white-space: normal; width: 100%; overflow-wrap: anywhere; }
tr.kot td { font-size: ${base * 1.45}pt; font-weight: 700; padding: 1mm 0; text-align: left; } tr.kot td:first-child { padding-right: 2mm; }
.qr { margin: 1.5mm auto; }
${paper === "a4" ? "body { max-width: 180mm; } .s3 { font-size: 30pt; }" : ""}
`;
  const lines = doc.lines.map((l) => line(l, paper)).join("\n");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>${css}</style></head><body>${lines}</body></html>`;
}
