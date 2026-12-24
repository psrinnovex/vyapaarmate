import { cache } from "react";
import { loadPlatform } from "./platform";

/**
 * For pages: reads the team's settings afresh, once while a page is made, before anything on it shows
 * a company detail or a price. A saved copy of a page lasts an hour (app/layout.tsx), or until an Admin
 * changes something (app/api/v2/admin/settings).
 */
export const platformForPage = cache(() => loadPlatform({ fresh: true }));

/** When this page is made: the time its festival is shown by, until the visitor's own clock takes over. */
export const pageMadeAt = cache(() => Date.now());
