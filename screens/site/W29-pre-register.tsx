import { Opening, WhenOpen, WhileCities } from "@/features/launch-live";
import Link from "@/ui/link";
import { OpenCities } from "@/ui/soon-street";
import { SitePage } from "@/ui/vm";
import { PreRegister } from "./parts/pre-register";

const START = (
  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
    <Link className="btn out" href="/join">
      Register your shop
    </Link>
    <Link className="btn out" href="/shops">
      Find a shop
    </Link>
  </div>
);

/** W29 Pre-register: shops and customers leave their number, before launch and then wherever we aren't open yet; the posters' QR code opens it. */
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
                    <Opening />
                  </span>
                </p>
                <h1 className="d">Pre-register for VyapaarMate</h1>
                <p className="s-pre-lead">Order from shops near you, or run your own shop&apos;s orders, payments and WhatsApp updates. Leave your number and we message you when we open in your area.</p>
              </div>
              <PreRegister />
            </>
          }
        >
          <WhileCities
            everywhere={
              <div className="s-pre-head">
                <h1 className="d">VyapaarMate is open</h1>
                <p className="s-pre-lead">There is nothing to wait for. Register your shop, or order from one near you.</p>
                <div style={{ marginTop: 28 }}>{START}</div>
              </div>
            }
          >
            <div className="s-pre-head">
              <h1 className="d">Coming to your area</h1>
              <p className="s-pre-lead">VyapaarMate opens one city at a time. Leave your number and we message you when we open where you are.</p>
              <div className="panel" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: 24, padding: "14px 16px" }}>
                <div style={{ flex: "1 1 200px" }}>
                  <OpenCities />
                </div>
                {START}
              </div>
            </div>
            <PreRegister />
          </WhileCities>
        </WhenOpen>
      </section>
    </SitePage>
  );
}
