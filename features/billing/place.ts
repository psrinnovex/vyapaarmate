import type { Served } from "../cities";

/**
 * The state a shop is in, from its GSTIN (first two digits) or else its PIN code (first digits).
 * Used for GST (place of supply) and the Founding 100 launch regions.
 */
const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
  "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh",
  "23": "Madhya Pradesh", "24": "Gujarat", "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "32": "Kerala", "33": "Tamil Nadu",
  "34": "Puducherry", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh"
};

/** PIN code prefixes (longest match first) to states. */
const PIN_STATES: [string, string][] = [
  ["403", "Goa"], ["605", "Puducherry"], ["160", "Chandigarh"], ["744", "Andaman and Nicobar Islands"], ["682", "Kerala"],
  ["50", "Telangana"], ["51", "Andhra Pradesh"], ["52", "Andhra Pradesh"], ["53", "Andhra Pradesh"],
  ["56", "Karnataka"], ["57", "Karnataka"], ["58", "Karnataka"], ["59", "Karnataka"],
  ["60", "Tamil Nadu"], ["61", "Tamil Nadu"], ["62", "Tamil Nadu"], ["63", "Tamil Nadu"], ["64", "Tamil Nadu"],
  ["67", "Kerala"], ["68", "Kerala"], ["69", "Kerala"], ["11", "Delhi"], ["12", "Haryana"], ["13", "Haryana"],
  ["14", "Punjab"], ["15", "Punjab"], ["16", "Punjab"], ["17", "Himachal Pradesh"], ["18", "Jammu and Kashmir"], ["19", "Jammu and Kashmir"],
  ["20", "Uttar Pradesh"], ["21", "Uttar Pradesh"], ["22", "Uttar Pradesh"], ["23", "Uttar Pradesh"], ["24", "Uttar Pradesh"], ["25", "Uttar Pradesh"],
  ["26", "Uttar Pradesh"], ["27", "Uttar Pradesh"], ["28", "Uttar Pradesh"], ["30", "Rajasthan"], ["31", "Rajasthan"], ["32", "Rajasthan"],
  ["33", "Rajasthan"], ["34", "Rajasthan"], ["36", "Gujarat"], ["37", "Gujarat"], ["38", "Gujarat"], ["39", "Gujarat"],
  ["40", "Maharashtra"], ["41", "Maharashtra"], ["42", "Maharashtra"], ["43", "Maharashtra"], ["44", "Maharashtra"],
  ["45", "Madhya Pradesh"], ["46", "Madhya Pradesh"], ["47", "Madhya Pradesh"], ["48", "Madhya Pradesh"], ["49", "Chhattisgarh"],
  ["70", "West Bengal"], ["71", "West Bengal"], ["72", "West Bengal"], ["73", "West Bengal"], ["74", "West Bengal"],
  ["75", "Odisha"], ["76", "Odisha"], ["77", "Odisha"], ["78", "Assam"], ["80", "Bihar"], ["81", "Jharkhand"], ["82", "Jharkhand"],
  ["83", "Jharkhand"], ["84", "Bihar"], ["85", "Bihar"]
];

export function stateOf(input: { gstin?: string | null; pincode?: string | null }): string {
  const gstin = input.gstin?.trim() ?? "";
  if (/^\d{2}[A-Z0-9]{13}$/i.test(gstin) && GST_STATES[gstin.slice(0, 2)]) return GST_STATES[gstin.slice(0, 2)];
  const pin = (input.pincode ?? "").replace(/\D/g, "");
  if (pin.length === 6) for (const [prefix, state] of PIN_STATES) if (pin.startsWith(prefix)) return state;
  return "";
}

/** Whether VyapaarMate is open anywhere in a launch region, so its Founding places can be taken now. */
export const regionOpen = (served: Served, region: string) =>
  served.everywhere || served.cities.some((city) => city.pins.some((start) => launchRegion({ pincode: start.padEnd(6, "0"), state: stateOf({ pincode: start.padEnd(6, "0") }) }) === region));

/** The Founding 100 launch region a place is in, if any. */
export function launchRegion(input: { city?: string; address?: string; state?: string; pincode?: string | null }): "bengaluru" | "andhra-pradesh" | null {
  const text = `${input.city ?? ""} ${input.address ?? ""}`;
  if (/bengaluru|bangalore/i.test(text) || /^560/.test((input.pincode ?? "").trim())) return "bengaluru";
  if (/andhra/i.test(input.state ?? "")) return "andhra-pradesh";
  return null;
}
