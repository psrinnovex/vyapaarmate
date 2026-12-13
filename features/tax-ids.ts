/**
 * Free checks on Indian tax and food-safety numbers, run as an owner types (web and phone app).
 * They catch typos and mix-ups from the numbers alone; the VyapaarMate team still compares each
 * number with the government's own search pages before approving a shop. Each returns the words
 * to show under the field, or null.
 */

const digits = (v: string) => v.replace(/\D/g, "");
const clean = (v: string) => v.trim().toUpperCase().replace(/\s+/g, "");

/** GST state codes, as the first two digits of a GSTIN. */
export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
  "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya",
  "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands",
  "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh"
};

const CODE = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The 15th character of a GSTIN, computed from the first 14 by the GST check-digit rule. */
export function gstinCheckDigit(first14: string) {
  const body = clean(first14);
  if (body.length !== 14) return null;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = CODE.indexOf(body[i]);
    if (value < 0) return null;
    const product = value * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CODE[(36 - (sum % 36)) % 36];
}

export function gstinError(value: string) {
  const g = clean(value);
  if (!g) return "Enter your GSTIN, or choose Not registered.";
  if (g.length !== 15) return "A GSTIN has 15 characters.";
  if (!GST_STATES[g.slice(0, 2)]) return "The first two digits are your state code (Karnataka is 29, Andhra Pradesh is 37).";
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return "This doesn't look like a GSTIN. Copy it from your GST certificate.";
  if (gstinCheckDigit(g.slice(0, 14)) !== g[14]) return "The last character doesn't fit the rest, so one character is mistyped. Copy it again from your GST certificate.";
  return null;
}

/** Characters 3 to 12 of a GSTIN are the PAN of the business that holds it. */
export const panOfGstin = (gstin: string) => clean(gstin).slice(2, 12);

/**
 * The 4th letter of a PAN says who holds it: C a company, F a firm or LLP, P a person (a
 * proprietor's shop uses the owner's own PAN). A company or LLP name with another letter is a
 * mix-up, usually the owner's personal PAN.
 */
export function panLegalError(pan: string, legalName: string) {
  const p = clean(pan);
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(p)) return null;
  const name = ` ${legalName.toUpperCase().replace(/[.,()]/g, " ").replace(/\s+/g, " ")} `;
  if (/ LLP /.test(name)) return p[3] === "F" ? null : "An LLP's PAN has F as its 4th letter. Enter the LLP's own PAN, not a partner's.";
  if (/ (PRIVATE LIMITED|PVT LTD|PVT LIMITED|PRIVATE LTD|LIMITED|LTD) /.test(name)) return p[3] === "C" ? null : "A company's PAN has C as its 4th letter. Enter the company's own PAN, not a director's.";
  return null;
}

/** 14 digits; the first is 1 for a licence and 2 for a registration. */
export function fssaiError(value: string) {
  const d = digits(value);
  if (!d) return "Food shops need an FSSAI licence or registration number.";
  if (d.length !== 14) return "An FSSAI number has 14 digits.";
  if (d[0] !== "1" && d[0] !== "2") return "An FSSAI number starts with 1 (licence) or 2 (registration). Copy it from your certificate.";
  return null;
}

/**
 * The GST states a pincode can be in, from its first two digits. Where a postal circle covers two
 * states or territories (Puducherry's towns, Goa, Sikkim) both are listed, so a check never blocks a
 * real shop.
 */
const PIN_STATES: Record<string, string[]> = {
  "11": ["07"], "12": ["06"], "13": ["06"], "14": ["03"], "15": ["03"], "16": ["03", "04"], "17": ["02"],
  "18": ["01"], "19": ["01", "38"], "20": ["09"], "21": ["09"], "22": ["09"], "23": ["09"], "24": ["09", "05"],
  "25": ["09"], "26": ["09", "05"], "27": ["09"], "28": ["09"], "30": ["08"], "31": ["08"], "32": ["08"],
  "33": ["08"], "34": ["08"], "36": ["24", "26"], "37": ["24"], "38": ["24"], "39": ["24", "26"], "40": ["27", "30"],
  "41": ["27"], "42": ["27"], "43": ["27"], "44": ["27"], "45": ["23"], "46": ["23"], "47": ["23"], "48": ["23"],
  "49": ["22"], "50": ["36"], "51": ["37"], "52": ["37"], "53": ["37", "34"], "56": ["29"], "57": ["29"],
  "58": ["29"], "59": ["29"], "60": ["33", "34"], "61": ["33"], "62": ["33"], "63": ["33"], "64": ["33"],
  "67": ["32", "34"], "68": ["32", "31"], "69": ["32"], "70": ["19"], "71": ["19"], "72": ["19"], "73": ["19", "11"],
  "74": ["19", "35"], "75": ["21"], "76": ["21"], "77": ["21"], "78": ["18"], "79": ["12", "13", "14", "15", "16", "17"],
  "80": ["10"], "81": ["10", "20"], "82": ["10", "20"], "83": ["10", "20"], "84": ["10"], "85": ["10"]
};

export function gstStatesOfPincode(pincode: string) {
  const d = digits(pincode);
  return d.length === 6 ? PIN_STATES[d.slice(0, 2)] ?? null : null;
}

/** GST is registered state by state: the shop needs the GSTIN of the state it stands in. */
export function gstinPlaceError(gstin: string, addressOrPincode: string) {
  const state = clean(gstin).slice(0, 2);
  const pin = addressOrPincode.match(/\b[1-9]\d{5}\b/)?.[0];
  const states = pin ? gstStatesOfPincode(pin) : null;
  if (!GST_STATES[state] || !states || states.includes(state)) return null;
  const where = states.map((s) => GST_STATES[s]).join(" or ");
  return `This GSTIN is registered in ${GST_STATES[state]} (${state}), but the shop's pincode ${pin} is in ${where}. Use the GSTIN for that state.`;
}
