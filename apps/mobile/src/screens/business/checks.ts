/**
 * Field checks for registering and settings, as the website's screens/join/parts/checks.ts has
 * them. Each returns the words to show under the field, or null. Pure functions: candidates to
 * move into features/ so both share one copy.
 */

export type Check = (value: string) => string | null;

const digits = (v: string) => v.replace(/\D/g, "");

/** Indian mobile: 10 digits starting 6 to 9, with or without +91 and spaces. */
export function cleanMobile(v: string) {
  const d = digits(v);
  return d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
}

/** "+91 98490 12345" once there are 10 digits. */
export const fmtMobile = (v: string) => {
  const d = cleanMobile(v);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : v;
};

export const CHECKS = {
  name: (v: string) => (v.trim().length < 2 ? "Add the full name." : null),
  required: (v: string) => (!v.trim() ? "Fill this in to continue." : null),
  mobile: (v: string) => {
    const d = cleanMobile(v);
    if (!d) return "Enter your mobile number.";
    if (d.length !== 10) return "A mobile number has 10 digits.";
    if (!/^[6-9]/.test(d)) return "Indian mobile numbers start with 6, 7, 8 or 9.";
    return null;
  },
  email: (v: string) => (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "Enter an email like name@example.com." : null),
  pan: (v: string) => {
    const p = v.trim().toUpperCase();
    if (!p) return "Enter your PAN.";
    return /^[A-Z]{5}\d{4}[A-Z]$/.test(p) ? null : "A PAN has 10 characters: 5 letters, 4 numbers, 1 letter (like ABCDE1234F).";
  },
  gstin: (v: string) => {
    const g = v.trim().toUpperCase();
    if (!g) return "Enter your GSTIN, or choose Not registered.";
    if (g.length !== 15) return "A GSTIN has 15 characters.";
    const state = Number(g.slice(0, 2));
    if (!(state >= 1 && state <= 38)) return "The first two digits are your state code (Andhra Pradesh is 37).";
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return "This doesn't look like a GSTIN. Copy it from your GST certificate.";
    return null;
  },
  gstinOptional: (v: string) => (v.trim() ? CHECKS.gstin(v) : null),
  ifsc: (v: string) => {
    const c = v.trim().toUpperCase();
    if (!c) return "Enter the IFSC of your branch.";
    return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(c) ? null : "An IFSC has 11 characters: 4 letters, a zero, then 6 letters or numbers (like HDFC0001234).";
  },
  account: (v: string) => {
    const d = digits(v);
    return d.length < 9 || d.length > 18 ? "An account number has 9 to 18 digits." : null;
  },
  upi: (v: string) => {
    const u = v.trim();
    if (!u) return "Enter your business UPI ID.";
    return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(u) ? null : "A UPI ID looks like yourshop@okaxis: a name, @, then the bank's handle.";
  },
  fssai: (v: string) => {
    const d = digits(v);
    if (!d) return "Food shops need an FSSAI licence or registration number.";
    return d.length === 14 ? null : "An FSSAI number has 14 digits.";
  },
  fssaiOptional: (v: string) => (digits(v) ? CHECKS.fssai(v) : null),
  validTo: (v: string, now = new Date()) => {
    const m = v.match(/(\d{1,2})\s*\/\s*(\d{4})/);
    if (!m) return "Write the expiry as month/year, like 03/2028.";
    const month = Number(m[1]);
    const year = Number(m[2]);
    if (month < 1 || month > 12) return "The month must be 1 to 12.";
    if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) return "This licence has expired. Renew it, then add the new date.";
    return null;
  },
  pincode: (v: string) => {
    const d = digits(v);
    if (!d) return "Enter the 6-digit pincode.";
    return /^[1-9]\d{5}$/.test(d) ? null : "A pincode has 6 digits and doesn't start with 0.";
  },
  addressWithPin: (v: string) => (v.trim().length < 10 ? "Add the full address." : /\b[1-9]\d{5}\b/.test(v) ? null : "Add the 6-digit pincode at the end of the address."),
  address: (v: string) => (v.trim().length < 10 ? "Add the full address customers can visit." : null),
  minutes: (v: string) => {
    const n = parseInt(v, 10);
    return !Number.isFinite(n) || n < 5 || n > 180 ? "Choose between 5 and 180 minutes." : null;
  },
  clinicReg: (v: string) => (!v.trim() || /^[A-Za-z0-9/\-. ]{4,30}$/.test(v.trim()) ? null : "Copy the number exactly as it is on the certificate."),
};

/** Banks by the first four letters of the IFSC, to show the name back to the owner. */
const IFSC_BANKS: Record<string, string> = {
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
  APGB: "Andhra Pradesh Grameena Vikas Bank",
};

export function bankFor(ifsc: string) {
  const code = ifsc.trim().toUpperCase();
  return CHECKS.ifsc(code) ? null : IFSC_BANKS[code.slice(0, 4)] ?? "Bank found";
}

/** The first problem in a list of [value, check] pairs, by field name; empty when all pass. */
export function problems(fields: Record<string, string | null>) {
  const out: Record<string, string> = {};
  for (const [name, problem] of Object.entries(fields)) if (problem) out[name] = problem;
  return out;
}
