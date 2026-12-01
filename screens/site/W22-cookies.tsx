import { SitePage } from "@/ui/vm";
import { CookiePanel } from "./parts/cookie-choice";

/**
 * W22 Cookie and analytics choice. On a first visit the bar and this panel appear over the page
 * (parts/cookie-choice, from the site layout); this page is where the choice can be changed later.
 */
export default function ScreenW22Cookies() {
  return (
    <SitePage>
      <section style={{ background: "#f2f4f0" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "64px 24px 120px" }}>
          <div style={{ maxWidth: 560, margin: "0 auto", background: "#fff", borderRadius: 22, padding: 28, boxShadow: "0 30px 60px -30px rgba(0,0,0,.45)" }}>
            <h1 className="sr-only">Cookie and analytics choices</h1>
            <CookiePanel />
          </div>
        </div>
      </section>
    </SitePage>
  );
}
