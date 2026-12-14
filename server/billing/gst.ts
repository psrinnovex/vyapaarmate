/** GST state codes (first two digits of a GSTIN), by the names shops type. */
const CODES: Record<string, string> = {
  "jammu and kashmir": "01", "himachal pradesh": "02", punjab: "03", chandigarh: "04", uttarakhand: "05", haryana: "06", delhi: "07",
  rajasthan: "08", "uttar pradesh": "09", bihar: "10", sikkim: "11", "arunachal pradesh": "12", nagaland: "13", manipur: "14",
  mizoram: "15", tripura: "16", meghalaya: "17", assam: "18", "west bengal": "19", jharkhand: "20", odisha: "21", chhattisgarh: "22",
  "madhya pradesh": "23", gujarat: "24", "dadra and nagar haveli and daman and diu": "26", maharashtra: "27", karnataka: "29", goa: "30",
  lakshadweep: "31", kerala: "32", "tamil nadu": "33", puducherry: "34", "andaman and nicobar islands": "35", telangana: "36",
  "andhra pradesh": "37", ladakh: "38"
};

/** The GST state code for a GSTIN or a state's name, or null when unknown. */
export function stateCode(state: string | null | undefined, gstin?: string | null): string | null {
  if (gstin && /^\d{2}[A-Z0-9]{13}$/i.test(gstin.trim())) return gstin.trim().slice(0, 2);
  const key = (state ?? "").trim().toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ");
  return CODES[key] ?? null;
}

/** "Andhra Pradesh (37)" for a GST state code, for the place of supply on a bill. */
export function placeOfSupply(code: string | null | undefined): string | null {
  const name = Object.entries(CODES).find(([, c]) => c === code)?.[0];
  if (!code || !name) return null;
  return `${name.replace(/\b(\w)(\w*)/g, (_, a: string, b: string) => (["and"].includes(a + b) ? a + b : a.toUpperCase() + b))} (${code})`;
}

/** A GSTIN's shape (15 characters with a valid check digit). */
export function validGstin(gstin: string): boolean {
  const g = gstin.trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = chars.indexOf(g[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return chars[(36 - (sum % 36)) % 36] === g[14];
}

/** Splits GST: CGST and SGST inside the seller's state, IGST across states or when a state is unknown. */
export function splitGst(gst: number, sellerState: string | null, buyerState: string | null) {
  if (sellerState && buyerState && sellerState === buyerState) {
    const cgst = Math.floor(gst / 2);
    return { cgst, sgst: gst - cgst, igst: 0 };
  }
  return { cgst: 0, sgst: 0, igst: gst };
}

/** "2026-27" for a time in India (the financial year starts on 1 April). */
export function financialYear(at: number): string {
  const ist = new Date(at + 5.5 * 3_600_000);
  const year = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}
