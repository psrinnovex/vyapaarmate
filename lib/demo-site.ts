/**
 * The demo runs as its own site: a second Vercel project from this repository with
 * NEXT_PUBLIC_VM_SITE=demo, where every screen works on sample data inside the browser. It holds no
 * database, keys or email settings (scripts/vercel-build.mjs refuses to build it with any), so
 * nothing done there can reach real shops, customers or money.
 *
 * The real site (NEXT_PUBLIC_SYNC_MODE=remote) sends /demo to NEXT_PUBLIC_DEMO_URL (next.config.mjs).
 */
export const demoSite = process.env.NEXT_PUBLIC_VM_SITE === "demo";

/** The real VyapaarMate, linked from the demo site's ribbon */
export const REAL_SITE = "https://vyapaarmate.com";
