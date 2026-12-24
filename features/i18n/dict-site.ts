import type { Row } from "./dict";
import { CHROME } from "./site/chrome";
import { CITIES } from "./site/cities";
import { ENTRY } from "./site/entry";
import { HOME } from "./site/home";
import { PLANS } from "./site/plans";

/** The website's hand-checked words (header and footer, home, demo, plans) and the three screens its buttons open, by part. */
export const SITE_PARTS: Record<string, Record<string, Row>> = { CHROME, HOME, PLANS, ENTRY, CITIES };
export const SITE: Record<string, Row> = { ...CHROME, ...HOME, ...PLANS, ...ENTRY, ...CITIES };
