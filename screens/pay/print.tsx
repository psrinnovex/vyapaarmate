"use client";

/** Prints the page, or saves it as a PDF from the print dialog. */
export function PrintButton() {
  return (
    <button type="button" className="btn out" style={{ marginTop: "24px" }} onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
