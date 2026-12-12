/**
 * Field checks for joining and settings. Each returns the words to show under the field, or null.
 * Messages say what is wrong and what to do (design system: copy).
 */

export type Check = (value: string) => string | null;

const digits = (v: string) => v.replace(/\D/g, "");

/** Indian mobile: 10 digits starting 6 to 9, with or without +91 and spaces. */
export function cleanMobile(v: string) {
  const d = digits(v);
  return d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
}

/** "MM/YYYY" from the month and year lists; a half pick stays as "03/" or "/2028" so the check can say what is missing */
export function monthValue(month: string, year: string) {
  return month && year ? `${month.padStart(2, "0")}/${year}` : month ? `${month.padStart(2, "0")}/` : year ? `/${year}` : "";
}

/** The month (1 to 12, as text) and year in a whole or half-picked "MM/YYYY" */
export function monthParts(value: string) {
  const m = value.match(/^\s*(\d{1,2})\s*\//);
  const y = value.match(/\/\s*(\d{4})\s*$/);
  return { month: m ? String(Number(m[1])) : "", year: y ? y[1] : "" };
}

/**
 * A mobile number as it is typed: digits only, a pasted +91 or 0 dropped, at most 10 digits,
 * grouped 5 and 5 ("98765 43210") the way it is printed on a card.
 */
export function typedMobile(v: string) {
  const t = v.trim();
  const all = digits(t.startsWith("+91") ? t.slice(3) : t).replace(/^0+/, "");
  const d = (all.length > 10 ? cleanMobile(all) : all).slice(0, 10);
  return d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
}

export const CHECKS: Record<string, Check> = {
  name: (v) => (v.trim().length < 2 ? "Add the full name." : null),
  required: (v) => (!v.trim() ? "Fill this in to continue." : null),
  mobile: (v) => {
    const d = cleanMobile(v);
    if (!d) return "Enter your mobile number.";
    if (d.length !== 10) return "A mobile number has 10 digits.";
    if (!/^[6-9]/.test(d)) return "Indian mobile numbers start with 6, 7, 8 or 9.";
    return null;
  },
  email: (v) => (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "Enter an email like name@example.com." : null),
  pan: (v) => {
    const p = v.trim().toUpperCase();
    if (!p) return "Enter your PAN.";
    return /^[A-Z]{5}\d{4}[A-Z]$/.test(p) ? null : "A PAN has 10 characters: 5 letters, 4 numbers, 1 letter (like ABCDE1234F).";
  },
  gstin: (v) => {
    const g = v.trim().toUpperCase();
    if (!g) return "Enter your GSTIN, or choose Not registered.";
    if (g.length !== 15) return "A GSTIN has 15 characters.";
    const state = Number(g.slice(0, 2));
    if (!(state >= 1 && state <= 38)) return "The first two digits are your state code (Andhra Pradesh is 37).";
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return "This doesn't look like a GSTIN. Copy it from your GST certificate.";
    return null;
  },
  gstinOptional: (v) => (v.trim() ? CHECKS.gstin(v) : null),
  ifsc: (v) => {
    const c = v.trim().toUpperCase();
    if (!c) return "Enter the IFSC of your branch.";
    return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(c) ? null : "An IFSC has 11 characters: 4 letters, a zero, then 6 letters or numbers (like HDFC0001234).";
  },
  account: (v) => {
    const d = digits(v);
    return d.length < 9 || d.length > 18 ? "An account number has 9 to 18 digits." : null;
  },
  upi: (v) => {
    const u = v.trim();
    if (!u) return "Enter your business UPI ID.";
    return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(u) ? null : "A UPI ID looks like yourshop@okaxis: a name, @, then the bank's handle.";
  },
  fssai: (v) => {
    const d = digits(v);
    if (!d) return "Food shops need an FSSAI licence or registration number.";
    return d.length === 14 ? null : "An FSSAI number has 14 digits.";
  },
  fssaiOptional: (v) => (digits(v) ? CHECKS.fssai(v) : null),
  validTo: (v) => {
    const m = v.match(/(\d{1,2})\s*\/\s*(\d{4})/);
    if (!m) return "Write the expiry as month/year, like 03/2028.";
    const month = Number(m[1]);
    const year = Number(m[2]);
    if (month < 1 || month > 12) return "The month must be 1 to 12.";
    const now = new Date();
    if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) return "This licence has expired. Renew it, then add the new date.";
    return null;
  },
  pincode: (v) => {
    const d = digits(v);
    if (!d) return "Enter the 6-digit pincode.";
    return /^[1-9]\d{5}$/.test(d) ? null : "A pincode has 6 digits and doesn't start with 0.";
  },
  addressWithPin: (v) => (v.trim().length < 10 ? "Add the full address." : /\b[1-9]\d{5}\b/.test(v) ? null : "Add the 6-digit pincode at the end of the address."),
  address: (v) => (v.trim().length < 10 ? "Add the full address customers can visit." : null),
  otp: (v) => (digits(v).length !== 6 ? "Enter all 6 digits of the code." : null),
  offerCode: (v) => (/^[A-Z0-9]{4,12}$/.test(v.trim().toUpperCase()) ? null : "Use 4 to 12 letters or numbers, no spaces."),
  percent: (v) => {
    const n = Number(v);
    return !v.trim() || !Number.isFinite(n) || n < 1 || n > 50 ? "Choose a discount between 1 and 50." : null;
  },
  rupees: (v) => {
    const n = Number(v.replace(/[,\s₹]/g, ""));
    return !v.trim() || !Number.isFinite(n) || n < 0 || n > 100000 ? "Enter an amount in rupees, up to ₹1,00,000." : null;
  },
  minutes: (v) => {
    const n = parseInt(v, 10);
    return !Number.isFinite(n) || n < 5 || n > 180 ? "Choose between 5 and 180 minutes." : null;
  },
  wholeNumber: (v) => (/^\d{1,3}$/.test(v.trim()) && Number(v) >= 1 ? null : "Enter a whole number, 1 or more."),
  clinicReg: (v) => (!v.trim() || /^[A-Za-z0-9/\-. ]{4,30}$/.test(v.trim()) ? null : "Copy the number exactly as it is on the certificate.")
};

/** Banks by the first four letters of the IFSC, to show the name back to the owner. */
export const IFSC_BANKS: Record<string, string> = {
  HDFC: "HDFC Bank",
  SBIN: "State Bank of India",
  ICIC: "ICICI Bank",
  UTIB: "Axis Bank",
  KKBK: "Kotak Mahindra Bank",
  PUNB: "Punjab National Bank",
  BARB: "Bank of Baroda",
  CNRB: "Canara Bank",
  UBIN: "Union Bank of India",
  IDIB: "Indian Bank",
  YESB: "Yes Bank",
  IDFB: "IDFC First Bank",
  APGB: "Andhra Pradesh Grameena Vikas Bank"
};

export function bankFor(ifsc: string) {
  const code = ifsc.trim().toUpperCase();
  return CHECKS.ifsc(code) ? null : IFSC_BANKS[code.slice(0, 4)] ?? "Bank found";
}

/** Rupees and paise for display: ₹1,24,560 or ₹234.82. Input is paise. */
export function inr(paise: number) {
  const r = Math.abs(paise) / 100;
  const frac = paise % 100 !== 0;
  return `${paise < 0 ? "−" : ""}₹${r.toLocaleString("en-IN", { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: frac ? 2 : 0 })}`;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
export const istDate = (at: number) => dateFmt.format(at);
export const istTime = (at: number) => timeFmt.format(at).replace("AM", "am").replace("PM", "pm");
