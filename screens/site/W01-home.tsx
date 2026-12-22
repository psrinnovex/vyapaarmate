import { StartLink, WhenOpen } from "@/features/launch-live";
import Link from "@/ui/link";
import { MONTHLY_PRICE, planPrice, rupees, type PaidPlan } from "@/features/billing/plans";
import { absoluteUrl } from "@/lib/site";
import { Icon, Qr, SitePage } from "@/ui/vm";
import { DayStory } from "./parts/day-story";
import { Billing, BillingSeg, Per, Price, Questions, StreetWalk } from "./parts/home-bits";
import { Hero } from "./parts/home-hero";
import { HomeSync } from "./parts/home-sync";
import { FoundingTotal } from "./parts/founding-left";
import { STREET, StreetCards } from "./parts/street-cards";
import { questions } from "./parts/questions";

const paid = (plan: PaidPlan) => {
  const [month, year] = [MONTHLY_PRICE[plan], planPrice(plan, "year")];
  return { monthly: month / 100, yearly: year / 100, per: [`a month, ${rupees(year)} a year`, "a year, 2 months free"] };
};
const plans = (): { name: string; monthly: number; yearly: number; per: string[]; long: string; short: string; cta: string; pro?: boolean }[] => [
  { name: "Free", monthly: 0, yearly: 0, per: ["forever", "forever"], long: "100 orders or bookings a month, your link and QR, UPI to your bank, one counter screen, Mitra's weekly summary.", short: "100 orders a month", cta: "Start free" },
  { name: "Growth", ...paid("growth"), long: "1,500 orders, 3 staff phones, automatic WhatsApp updates, GST invoices, offers, Mitra's daily plan and forecasts.", short: "1,500 orders, 3 staff phones", cta: "Choose Growth" },
  { name: "Pro", ...paid("pro"), long: "Unlimited orders, 10 staff phones, 3 counter screens, payments confirmed automatically, the full Mitra with price tests and regulars to remind.", short: "Unlimited, auto-confirmed payments", cta: "Choose Pro", pro: true }
];

/** W01 Home: one responsive page, the desktop board from 900px and the phone board below. */
export default function ScreenW01Home() {
  return (
    <SitePage>
      <Hero />

      <section id="day" aria-label="A day at the counter" style={{ borderTop: "1px solid #dfe3dc" }}>
        <DayStory />
      </section>

      <section id="sync" className="night" aria-labelledby="sync-title">
        <div className="s-sync-wrap" style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px" }}>
          <h2 id="sync-title" className="d" style={{ fontSize: "clamp(40px, 6vw, 80px)", color: "#fff", maxWidth: 900 }}>
            Change it once. Every screen knows.
          </h2>
          <p className="s-sync-lead" style={{ fontSize: 18, color: "#a6ada3", maxWidth: 640, marginTop: 20 }}>
            <span className="only-wide">
              Mark something sold out on the owner&apos;s phone. The counter screen and every customer&apos;s menu change within a second, with no refresh. If the internet drops, the phone keeps the change and sends it when it is back. These screens are live: try it.
            </span>
            <span className="only-narrow">Mark something sold out on the owner&apos;s phone; the counter screen and customers&apos; menus change within a second. Offline? The phone keeps the change.</span>
          </p>
          <HomeSync />
        </div>
      </section>

      <section id="shops" aria-labelledby="shops-title">
        <div className="s-shops-wrap" style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px 64px" }}>
          <h2 id="shops-title" className="d" style={{ fontSize: "clamp(40px, 5.5vw, 76px)" }}>
            Made for the shops on your street
          </h2>
          <p className="muted only-wide" style={{ fontSize: 18, marginTop: 16 }}>
            The same counter, set up for how each kind of shop works. Tap a card to turn it over.
          </p>
          <StreetWalk>
            <StreetCards kinds={STREET} />
          </StreetWalk>
          <p className="muted only-narrow" style={{ fontSize: 14, marginTop: 10 }}>
            Tap a card, or its i, to see what it does. Swipe for more kinds of shop
          </p>
        </div>
      </section>

      <section id="ai" aria-labelledby="ai-title" style={{ borderTop: "1px solid #dfe3dc" }}>
        <div className="s-ai-wrap" style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px", display: "flex", flexWrap: "wrap", gap: 56, alignItems: "center" }}>
          <div style={{ flex: "999 1 520px", minWidth: 0 }}>
            <h2 id="ai-title" className="d" style={{ fontSize: "clamp(40px, 5.5vw, 76px)" }}>
              Mitra reads your sales so you don&apos;t have to
            </h2>
            <p className="s-ai-lead" style={{ fontSize: 19, marginTop: 18, maxWidth: "60ch" }}>
              <span className="only-wide">Every morning: what to make ready, when it will be busy, and which regulars to bring back. In Telugu, Kannada, Hindi or English, by voice too.</span>
              <span className="only-narrow">What to make ready, when it will be busy, which regulars to bring back. By voice too.</span>
            </p>
            <ul style={{ fontSize: 17, lineHeight: 1.7, paddingLeft: 20, marginTop: 16 }}>
              <li>Ranges, with how often they held for your shop</li>
              <li>Weekly summary on every plan; daily plan and forecasts on Growth and Pro</li>
              <li>Nothing changes until you tap</li>
            </ul>
            <div className="s-ai-ctas" style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
              <Link className="btn out lg" href="/ai">
                See how it works
              </Link>
              <WhenOpen>
                <Link className="btn signal lg" href="/demo/console/mitra">
                  Try it in the demo
                </Link>
              </WhenOpen>
            </div>
          </div>
          <div style={{ flex: "1 1 340px", display: "flex", justifyContent: "center", position: "relative" }}>
            <img className="s-ai-bulb" src="/clay/light_bulb.png" alt="" width={88} height={88} style={{ display: "block", flexShrink: 0, width: 88, height: 88, position: "absolute", left: 0, top: -40, transform: "rotate(-10deg)", zIndex: 2 }} />
            <div style={{ width: "100%", maxWidth: 320, background: "#fff", border: "2px solid #000", borderRadius: 22, padding: 18, boxShadow: "0 18px 40px -22px rgba(0,0,0,.35)" }}>
              <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
                <Icon name="star" size={14} />
                Mitra, 5:45 am
              </span>
              <p className="d" style={{ fontSize: 22, marginTop: 12 }}>
                Make ready by 7 am
              </p>
              {[
                ["Masala dosa", 70, 80],
                ["Idli, 2 pieces", 60, 70],
                ["Filter coffee", 140, 160]
              ].map(([name, lo, hi]) => (
                <p key={name} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #dfe3dc", fontSize: 14 }}>
                  <span>{name}</span>
                  <b className="num" style={{ fontSize: 16 }}>
                    {lo} to {hi}
                  </b>
                </p>
              ))}
              <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                Last 4 Saturdays, the real total landed inside the range 3 times.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="pricing" aria-labelledby="pricing-title" style={{ borderTop: "1px solid #dfe3dc" }}>
        <Billing>
          <div className="s-price-wrap" style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px" }}>
            <h2 id="pricing-title" className="d" style={{ fontSize: "clamp(40px, 5.5vw, 76px)" }}>
              Start free. No percentage of your sales.
            </h2>
            <p className="muted s-price-lead" style={{ fontSize: 18, marginTop: 16, maxWidth: 760 }}>
              Per shop, before 18% GST. 0% commission and no setup fee; online orders and bookings cost a flat ₹10 each, counter bills nothing. Customers pay your own UPI ID, so the money reaches your bank in seconds.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", marginTop: 18 }}>
              <BillingSeg />
              <p className="chip ok s-wchip only-wide" style={{ height: 36, fontSize: 14 }}>
                Founding 100: Pro free for three months for the first 100 shops.<FoundingTotal /> No card needed.
              </p>
            </div>
            <div className="s-plans">
              {plans().map((p) => (
                <div key={p.name} className="s-plan" data-pro={p.pro ? "true" : undefined}>
                  <p className="d s-plan-name" style={{ fontSize: 32 }}>
                    {p.name}
                  </p>
                  <p className="num s-plan-price" style={{ fontSize: 48, marginTop: 8 }}>
                    <Price monthly={p.monthly} yearly={p.yearly} />
                  </p>
                  <p className="muted s-plan-short">{p.short}</p>
                  <p className="muted s-plan-per" style={{ fontSize: 14 }}>
                    <Per monthly={p.per[0]} yearly={p.per[1]} />
                  </p>
                  <p className="s-plan-long" style={{ fontSize: 16, marginTop: 14 }}>
                    {p.long}
                  </p>
                  <StartLink className={`btn ${p.pro ? "signal" : "out"} s-plan-cta`} style={{ marginTop: 18 }} href="/join">
                    {p.cta}
                  </StartLink>
                </div>
              ))}
            </div>
            <p className="chip ok s-wchip only-narrow" style={{ marginTop: 12 }}>
              Founding 100: Pro free for three months. No card.
            </p>
            <p className="muted" style={{ fontSize: 15, marginTop: 16 }}>
              Clinics: unlimited bookings on every plan, priced by number of doctors; no fees per patient, ever.{" "}
              <Link href="/pricing" style={{ fontWeight: 600 }}>
                See every plan in detail
              </Link>
            </p>
          </div>
        </Billing>
      </section>

      <section id="questions" aria-labelledby="questions-title" style={{ borderTop: "1px solid #dfe3dc" }}>
        <div className="s-qa-wrap" style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px", display: "flex", flexWrap: "wrap", gap: 48 }}>
          <h2 id="questions-title" className="d" style={{ flex: "1 1 320px", fontSize: "clamp(40px, 4.5vw, 64px)" }}>
            Questions owners ask
          </h2>
          <Questions items={questions()} />
        </div>
      </section>

      <section style={{ background: "#f2f4f0", borderTop: "1px solid #dfe3dc" }} aria-labelledby="open-title">
        <div className="s-close-wrap" style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px", display: "flex", flexWrap: "wrap", gap: 56, alignItems: "center" }}>
          <div style={{ flex: "999 1 520px", minWidth: 0 }}>
            <div className="s-close-clay" style={{ display: "flex", gap: 8, marginBottom: 18 }}>
              <img src="/clay/bellhop_bell.png" alt="" width={72} height={72} style={{ display: "block", flexShrink: 0, width: 72, height: 72 }} />
            </div>
            <h2 id="open-title" className="d" style={{ fontSize: "clamp(44px, 6vw, 88px)", fontWeight: 790 }}>
              <WhenOpen before="Be ready when we open">Open your counter today.</WhenOpen>
            </h2>
            <p className="s-close-lead" style={{ fontSize: 19, marginTop: 20, maxWidth: 560 }}>
              <WhenOpen before="Pre-register in about a minute. We message you when VyapaarMate opens in your area, and our team helps you set up your menu and link.">
                Register in about five minutes. Our team checks your details, sets up your menu with you, and your link goes live.
              </WhenOpen>
            </p>
            <div className="s-close-ctas" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 28 }}>
              <StartLink className="btn signal lg" href="/join" before="Pre-register your shop">
                Register your shop
              </StartLink>
              <StartLink className="btn out lg" href="/demo" who="customer" before="I'm a customer">
                Try the live demo
              </StartLink>
            </div>
          </div>
          <figure style={{ flex: "0 0 248px", margin: 0, background: "#fff", border: "3px solid #000", borderRadius: "64px 64px 18px 18px", padding: "28px 24px 20px", textAlign: "center" }}>
            <WhenOpen
              before={
                <>
                  <p className="d" style={{ fontSize: 24 }}>
                    Scan to <span style={{ whiteSpace: "nowrap" }}>pre-register</span>
                  </p>
                  <Link href="/pre-register" aria-label="Pre-register" style={{ display: "block", width: 176, height: 176, margin: "14px auto 0" }}>
                    <Qr kind="shop" value={absoluteUrl("/pre-register?from=site")} />
                  </Link>
                  <figcaption className="muted" style={{ fontSize: 13, marginTop: 10 }}>
                    Free, for shops and customers
                  </figcaption>
                </>
              }
            >
              <p className="muted d" style={{ fontSize: 15, fontWeight: 600, fontStretch: "100%" }}>
                Scan to order from
              </p>
              <p className="d" style={{ fontSize: 24, marginTop: 4 }}>
                Sri Sai Tiffins
              </p>
              <Link href="/demo/s/sri-sai-tiffins" aria-label="Open Sri Sai Tiffins, the sample shop" style={{ display: "block", width: 176, height: 176, margin: "14px auto 0" }}>
                <Qr kind="shop" />
              </Link>
              <figcaption className="muted" style={{ fontSize: 13, marginTop: 10 }}>
                Opens the sample shop. Yours opens your shop.
              </figcaption>
            </WhenOpen>
          </figure>
        </div>
      </section>
    </SitePage>
  );
}
