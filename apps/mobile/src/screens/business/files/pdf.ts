import QRCode from "qrcode";

/**
 * A one-page PDF built by hand (no library), as the website's screens/join/parts/pdf.ts makes its
 * demo invoices: lines of Helvetica text (Latin only; "Rs." stands in for the rupee sign) and,
 * for the QR standee, a QR code drawn as filled squares.
 */
export interface PdfLine {
  text: string;
  size?: number;
  bold?: boolean;
  gap?: number;
  /** Centred on the page instead of starting at the left margin. */
  center?: boolean;
}

const PAGE = { width: 595, height: 842 };

export const pdfText = (s: string) =>
  s
    .replace(/₹/g, "Rs.")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/([\\()])/g, "\\$1");

function textBlock(lines: PdfLine[], start: number, ops: string[]) {
  let y = start;
  ops.push("BT");
  for (const line of lines) {
    const size = line.size ?? 11;
    y -= (line.gap ?? 6) + size;
    const text = pdfText(line.text);
    // Helvetica is about half an em wide per character: close enough to centre a short line.
    const x = line.center ? Math.max(56, Math.round((PAGE.width - text.length * size * 0.52) / 2)) : 56;
    ops.push(`/${line.bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${text}) Tj`);
  }
  ops.push("ET");
  return y;
}

/** The page: text lines from the top, then (optionally) a centred QR code and lines under it. */
export function pdfDocument(lines: PdfLine[], qr?: { value: string; size: number; after?: PdfLine[] }) {
  const ops: string[] = [];
  const y = textBlock(lines, 800, ops);
  if (qr) {
    const code = QRCode.create(qr.value, { errorCorrectionLevel: "M" });
    const n = code.modules.size;
    const cell = qr.size / n;
    const left = (PAGE.width - qr.size) / 2;
    const top = y - 24;
    ops.push("0 0 0 rg");
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++)
        if (code.modules.data[row * n + col]) ops.push(`${(left + col * cell).toFixed(2)} ${(top - (row + 1) * cell).toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
    if (qr.after?.length) textBlock(qr.after, top - qr.size - 8, ops);
  }
  const stream = ops.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return out;
}
