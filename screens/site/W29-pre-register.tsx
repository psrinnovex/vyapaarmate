import { Opening, WhenOpen } from "@/features/launch-live";
import Link from "@/ui/link";
import { SitePage } from "@/ui/vm";
import { PreRegister } from "./parts/pre-register";

/** W29 Pre-register: before launch, shops and customers leave their number; the posters' QR code opens it. */
export default function ScreenW29PreRegister() {
  return (
    <SitePage>
      <section className="s-pre">
        <WhenOpen
          before={
            <>
              <div className="s-pre-head">
                <p className="s-hero-eyebrow">
                  <span>
                    <Opening place=" in Bengaluru and Andhra Pradesh" />
                  </span>
                </p>
                <h1 className="d">Pre-register for VyapaarMate</h1>
                <p className="s-pre-lead">Order from shops near you, or run your own shop&apos;s orders, payments and WhatsApp updates. Leave your number and we message you when we open in your area.</p>
              </div>
              <PreRegister />
            </>
          }
        >
          <div className="s-pre-head">
            <h1 className="d">VyapaarMate is open</h1>
            <p className="s-pre-lead">There is nothing to wait for. Register your shop, or order from one near you.</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 28 }}>
              <Link className="btn signal lg" href="/join">
                Register your shop
              </Link>
              <Link className="btn out lg" href="/shops">
                Find a shop
              </Link>
            </div>
          </div>
        </WhenOpen>
      </section>
    </SitePage>
  );
}
