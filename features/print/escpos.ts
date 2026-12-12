import QRCode from "qrcode";
import type { Paper, PrintDoc, PrintLine } from "./receipt";

/**
 * A print document drawn as a picture and turned into ESC/POS raster commands, the language of
 * almost every 58 mm and 80 mm thermal receipt printer. Printing a picture (instead of the
 * printer's own fonts) prints Telugu, Hindi, Tamil and every other script, and the UPI QR code,
 * on the cheapest printer. Runs in the browser (it draws on a canvas).
 */

/** Dots across the printable width at 203 dpi. */
export const DOTS: Record<Exclude<Paper, "a4">, number> = { "58": 384, "80": 576 };

interface Op {
  y: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

const FONT = `Arial, "Noto Sans", "Nirmala UI", "Noto Sans Telugu", "Noto Sans Devanagari", "Noto Sans Kannada", "Noto Sans Tamil", sans-serif`;

/** Splits text into lines that fit the width, breaking long words when they must. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      if (ctx.measureText(word).width <= width) {
        line = word;
        continue;
      }
      // A word wider than the line: break it by characters.
      let part = "";
      for (const ch of Array.from(word)) {
        if (ctx.measureText(part + ch).width > width && part) {
          out.push(part);
          part = ch;
        } else part += ch;
      }
      line = part;
    }
    out.push(line);
  }
  return out;
}

/** Draws the document on a canvas `dots` wide; returns the canvas. */
export function drawDoc(doc: PrintDoc, dots: number, canvas: HTMLCanvasElement = document.createElement("canvas")): HTMLCanvasElement {
  const base = dots >= 576 ? 24 : 21;
  const pad = 4;
  const inner = dots - pad * 2;
  canvas.width = dots;
  canvas.height = 10;
  const ctx = canvas.getContext("2d")!;
  const font = (size: number, bold?: boolean) => `${bold ? 700 : 400} ${Math.round(size)}px ${FONT}`;
  const px = (size?: number) => (size === 3 ? base * 3 : size === 2 ? base * 1.45 : base);
  const ops: Op[] = [];
  let y = 6;

  const text = (s: string, x: number, top: number, size: number, bold: boolean, align: CanvasTextAlign) => {
    ops.push({
      y: top,
      draw: (c) => {
        c.font = font(size, bold);
        c.textAlign = align;
        c.textBaseline = "top";
        c.fillStyle = "#000";
        c.fillText(s, x, top);
      }
    });
  };

  for (const l of doc.lines as PrintLine[]) {
    if (l.t === "text") {
      const size = px(l.size);
      ctx.font = font(size, l.bold);
      const x = l.align === "center" ? dots / 2 : l.align === "right" ? dots - pad : pad;
      for (const part of wrap(ctx, l.text, inner)) {
        text(part, x, y, size, !!l.bold, l.align === "center" ? "center" : l.align === "right" ? "right" : "left");
        y += Math.round(size * 1.25);
      }
    } else if (l.t === "row") {
      const size = px(l.size);
      ctx.font = font(size, l.bold);
      const rightW = ctx.measureText(l.right).width;
      const parts = wrap(ctx, l.left, Math.max(inner * 0.4, inner - rightW - 12));
      text(l.right, dots - pad, y, size, !!l.bold, "right");
      for (const part of parts) {
        text(part, pad, y, size, !!l.bold, "left");
        y += Math.round(size * 1.25);
      }
    } else if (l.t === "rule") {
      const top = y + 4;
      const heavy = !!l.heavy;
      ops.push({
        y: top,
        draw: (c) => {
          c.fillStyle = "#000";
          if (heavy) c.fillRect(pad, top, inner, 3);
          else for (let x = pad; x < dots - pad; x += 10) c.fillRect(x, top, 6, 2);
        }
      });
      y += 12;
    } else if (l.t === "gap") {
      y += 10 * (l.size ?? 1);
    } else if (l.t === "items") {
      ctx.font = font(base, false);
      const qtyW = l.prices ? Math.round(base * 2.2) : Math.round(base * 2.8);
      const rateW = l.prices && dots >= 576 ? Math.round(base * 4.6) : 0;
      const amtW = l.prices ? Math.round(base * 4.8) : 0;
      const nameW = inner - qtyW - rateW - amtW - 8;
      if (l.prices) {
        text("Item", pad, y, base, true, "left");
        text("Qty", pad + nameW + qtyW, y, base, true, "right");
        if (rateW) text("Rate", pad + nameW + qtyW + rateW, y, base, true, "right");
        text("Amount", dots - pad, y, base, true, "right");
        y += Math.round(base * 1.3);
      }
      for (const r of l.rows) {
        if (l.prices) {
          ctx.font = font(base, false);
          const parts = wrap(ctx, r.name, nameW);
          text(String(r.qty), pad + nameW + qtyW, y, base, false, "right");
          if (rateW) text(r.rate, pad + nameW + qtyW + rateW, y, base, false, "right");
          text(r.amount, dots - pad, y, base, false, "right");
          for (const part of parts) {
            text(part, pad, y, base, false, "left");
            y += Math.round(base * 1.25);
          }
        } else {
          const size = base * 1.45;
          ctx.font = font(size, true);
          text(`${r.qty} x`, pad, y, size, true, "left");
          for (const part of wrap(ctx, r.name, inner - qtyW)) {
            text(part, pad + qtyW, y, size, true, "left");
            y += Math.round(size * 1.3);
          }
        }
      }
    } else if (l.t === "qr") {
      const code = QRCode.create(l.value, { errorCorrectionLevel: "M" });
      const n = code.modules.size;
      const scale = Math.max(2, Math.floor((dots * 0.55) / (n + 4)));
      const size = scale * (n + 4);
      const left = Math.round((dots - size) / 2);
      const top = y + 4;
      ops.push({
        y: top,
        draw: (c) => {
          c.fillStyle = "#000";
          for (let qy = 0; qy < n; qy++) for (let qx = 0; qx < n; qx++) if (code.modules.data[qy * n + qx]) c.fillRect(left + (qx + 2) * scale, top + (qy + 2) * scale, scale, scale);
        }
      });
      y += size + 8;
      if (l.caption) {
        ctx.font = font(base * 0.9, false);
        for (const part of wrap(ctx, l.caption, inner)) {
          text(part, dots / 2, y, base * 0.9, false, "center");
          y += Math.round(base * 1.15);
        }
      }
    }
  }
  canvas.height = y + 24;
  const draw = canvas.getContext("2d")!;
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, canvas.width, canvas.height);
  for (const op of ops) op.draw(draw);
  return canvas;
}

/** ESC/POS bytes for a canvas: raster bands, a feed and a cut, repeated for copies. */
export function escposFromCanvas(canvas: HTMLCanvasElement, copies = 1, cut = true): Uint8Array {
  const { width, height } = canvas;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
  const rowBytes = Math.ceil(width / 8);
  const bits = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      if (pixels[i + 3] > 128 && lum < 150) bits[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return escposRaster(bits, rowBytes, height, copies, cut);
}

/** Wraps 1-bit rows (1 = black, most significant bit first) in ESC/POS commands. */
export function escposRaster(bits: Uint8Array, rowBytes: number, height: number, copies = 1, cut = true): Uint8Array {
  const parts: number[] = [];
  const BAND = 128; // rows per command: small enough for printers with little memory
  for (let c = 0; c < Math.max(1, copies); c++) {
    parts.push(0x1b, 0x40); // initialise
    for (let top = 0; top < height; top += BAND) {
      const rows = Math.min(BAND, height - top);
      parts.push(0x1d, 0x76, 0x30, 0x00, rowBytes & 0xff, rowBytes >> 8, rows & 0xff, rows >> 8);
      const slice = bits.subarray(top * rowBytes, (top + rows) * rowBytes);
      for (let i = 0; i < slice.length; i++) parts.push(slice[i]);
    }
    parts.push(0x1b, 0x64, 0x04); // feed 4 lines
    if (cut) parts.push(0x1d, 0x56, 0x42, 0x00); // partial cut (printers without a cutter ignore it)
  }
  return Uint8Array.from(parts);
}
