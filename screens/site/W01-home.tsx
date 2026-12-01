import Link from "next/link";
import { Icon, Qr, SitePage } from "@/ui/vm";
import { DayStory } from "./parts/day-story";
import { Billing, BillingSeg, Per, Price, Questions, StreetWalk } from "./parts/home-bits";
import { Hero } from "./parts/home-hero";
import { HomeSync } from "./parts/home-sync";

const STREET = [
  { kind: "tiffin-centre", loc: "శ్రీ సాయి టిఫిన్స్", en: "Sri Sai Tiffins", name: "Tiffin centre", clay: "steaming_bowl", text: "Rush-hour orders queue in arrival order; sold-out dishes leave the menu by themselves; regulars hear on WhatsApp when breakfast is ready." },
  { kind: "salon", loc: "ಗ್ಲೋ ಸಲೂನ್", en: "Glow Salon", name: "Salon", clay: "barber_pole", text: "Customers book a slot and a stylist; the front desk sees the day; regulars get a reminder the evening before." },
  { kind: "clinic", loc: "కేర్ క్లినిక్", en: "Care Clinic", name: "Clinic", clay: "stethoscope", text: "Book a consultation or join today's token queue; patients see their turn coming live; fees by UPI; no medical records kept." },
  { kind: "kirana", loc: "अन्नपूर्णा किराना", en: "Annapurna Kirana", name: "Kirana store", clay: "shopping_cart", text: "Customers send their list; you pack it and mark it ready for pickup; each UPI payment is matched to its order." },
  { kind: "bakery", loc: "ಫ್ರೆಶ್ ಬೇಕ್ಸ್", en: "Fresh Bakes", name: "Bakery", clay: "birthday_cake", text: "Puffs for now and cakes for a date; today's batch leaves the menu at zero; customers hear when the cake is ready." },
  { kind: "cloud-kitchen", loc: "స్పైస్ బాక్స్", en: "Spice Box", name: "Cloud kitchen", clay: "takeout_box", text: "Your own link with no marketplace cut; tickets on the kitchen tablet; customers hear when the food is on its way." }
];

const PLANS = [
  { name: "Free", monthly: 0, yearly: 0, per: ["forever", "forever"], long: "100 orders or bookings a month, your link and QR, UPI to your bank, one counter screen, Mitra's weekly summary.", short: "100 orders a month", cta: "Start free" },
  { name: "Growth", monthly: 199, yearly: 1990, per: ["a month, ₹1,990 a year", "a year, 2 months free"], long: "1,500 orders, 3 staff phones, automatic WhatsApp updates, GST invoices, offers, Mitra's daily plan and forecasts.", short: "1,500 orders, 3 staff phones", cta: "Choose Growth" },
  { name: "Pro", monthly: 499, yearly: 4990, per: ["a month, ₹4,990 a year", "a year, 2 months free"], long: "Unlimited orders, 10 staff phones, 3 counter screens, payments confirmed automatically, the full Mitra with price tests and regulars to remind.", short: "Unlimited, auto-confirmed payments", cta: "Choose Pro", pro: true }
];

const QUESTIONS = [
  { q: "Do my customers need to install an app?", a: "No. They open your link or scan the QR standee at your counter and order in the browser. The VyapaarMate app is there for customers who want it, never required." },
  { q: "How does UPI money reach my bank?", a: "Customers pay your own UPI ID, so the money goes straight to your bank in seconds. VyapaarMate never holds it and takes no cut. On Pro, payments can be confirmed automatically through your own Cashfree account." },
  { q: "What happens when the internet drops?", a: "Your phone keeps working. Every change is saved on the phone and sent, in order, when the internet is back, so no screen drifts. Customers see a change once it has arrived." },
  { q: "Who gets WhatsApp messages from my shop?", a: "Only customers who agreed. Order updates go to those who asked for them, and offers only to those who said yes to offers. Anyone can turn them off, from the next message." },
  { q: "Can I stop anytime?", a: "Yes. There is no contract and no setup fee. Stop paying and your shop moves to Free with all its data, or delete your account and your data with it." }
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
            The same counter, set up for how each kind of shop works. Scroll walks you down the street.
          </p>
          <StreetWalk>
            {STREET.map((s) => (
              <Link key={s.kind} href={`/for/${s.kind}`} role="listitem" transitionTypes={["nav-forward"]}>
                <div className="board">
                  <span className="loc" style={{ fontSize: 21 }}>
                    {s.loc}
                  </span>
                  <span className="en" style={{ fontSize: 19 }}>
                    {s.en}
                  </span>
                </div>
                <div className="card" style={{ padding: 20, marginTop: 18 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                    <p className="d" style={{ fontSize: 24 }}>
                      {s.name}
                    </p>
                    <img src={`/clay/${s.clay}.png`} alt="" width={64} height={64} style={{ display: "block", flexShrink: 0, width: 64, height: 64, margin: "-8px -6px -8px 0" }} />
                  </div>
                  <p style={{ fontSize: 16, marginTop: 10 }}>{s.text}</p>
                </div>
              </Link>
            ))}
          </StreetWalk>
          <p className="muted only-narrow" style={{ fontSize: 14, marginTop: 10 }}>
            Swipe for tiffin centres, kirana stores, bakeries and kitchens.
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
              <Link className="btn signal lg" href="/console/mitra">
                Try it in the demo
              </Link>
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
                <p key={name} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid #dfe3dc", fontSize: 14 }}>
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
              Start free. No cut of your orders.
            </h2>
            <p className="muted s-price-lead" style={{ fontSize: 18, marginTop: 16, maxWidth: 760 }}>
              Per shop, before 18% GST. 0% commission and no setup fee. Customers pay your own UPI ID, so the money reaches your bank in seconds.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", marginTop: 18 }}>
              <BillingSeg />
              <p className="chip ok s-wchip only-wide" style={{ height: 36, fontSize: 14 }}>
                Founding 100: Pro free for six months for the first 100 shops. [N] places left. No card needed.
              </p>
            </div>
            <div className="s-plans">
              {PLANS.map((p) => (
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
                  <Link className={`btn ${p.pro ? "signal" : "out"} s-plan-cta`} style={{ marginTop: 18 }} href="/join">
                    {p.cta}
                  </Link>
                </div>
              ))}
            </div>
            <p className="chip ok s-wchip only-narrow" style={{ marginTop: 12 }}>
              Founding 100: Pro free for six months. No card.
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
          <Questions items={QUESTIONS} />
        </div>
      </section>

      <section style={{ background: "#f2f4f0", borderTop: "1px solid #dfe3dc" }} aria-labelledby="open-title">
        <div className="s-close-wrap" style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px", display: "flex", flexWrap: "wrap", gap: 56, alignItems: "center" }}>
          <div style={{ flex: "999 1 520px", minWidth: 0 }}>
            <div className="s-close-clay" style={{ display: "flex", gap: 8, marginBottom: 18 }}>
              <img src="/clay/bellhop_bell.png" alt="" width={72} height={72} style={{ display: "block", flexShrink: 0, width: 72, height: 72 }} />
              <img src="/clay/sparkles.png" alt="" width={56} height={56} style={{ display: "block", flexShrink: 0, width: 56, height: 56, marginTop: -6 }} />
            </div>
            <h2 id="open-title" className="d" style={{ fontSize: "clamp(44px, 6vw, 88px)", fontWeight: 790 }}>
              Open your counter today.
            </h2>
            <p className="s-close-lead" style={{ fontSize: 19, marginTop: 20, maxWidth: 560 }}>
              Register in about five minutes. Our team checks your details, sets up your menu with you, and your link goes live.
            </p>
            <div className="s-close-ctas" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 28 }}>
              <Link className="btn signal lg" href="/join">
                Register your shop
              </Link>
              <Link className="btn out lg" href="/demo">
                Try the live demo
              </Link>
            </div>
          </div>
          <figure style={{ flex: "0 0 248px", margin: 0, background: "#fff", border: "3px solid #000", borderRadius: "64px 64px 18px 18px", padding: "28px 24px 20px", textAlign: "center" }}>
            <p className="muted d" style={{ fontSize: 15, fontWeight: 600, fontStretch: "100%" }}>
              Scan to order from
            </p>
            <p className="d" style={{ fontSize: 24, marginTop: 4 }}>
              Sri Sai Tiffins
            </p>
            <Link href="/s/sri-sai-tiffins" aria-label="Open Sri Sai Tiffins, the sample shop" style={{ display: "block", width: 176, height: 176, margin: "14px auto 0" }}>
              <Qr kind="shop" />
            </Link>
            <figcaption className="muted" style={{ fontSize: 13, marginTop: 10 }}>
              Opens the sample shop. Yours opens your shop.
            </figcaption>
          </figure>
        </div>
      </section>
    </SitePage>
  );
}
