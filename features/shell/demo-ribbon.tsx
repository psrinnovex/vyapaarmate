import { demoSite, REAL_SITE } from "@/lib/demo-site";

/** On the demo site, a line above every page that says it is sample data, with the way to the real site */
export function DemoRibbon() {
  if (!demoSite) return null;
  return (
    <div className="demo-ribbon" role="note">
      <span>Demo with sample data, nothing here is saved or sent</span>
      <a href={REAL_SITE}>Go to VyapaarMate</a>
    </div>
  );
}
