"use client";

import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { InCities, Opening, StartLink, WhenOpen } from "@/features/launch-live";
import Link from "@/ui/link";
import { useEffect, useState } from "react";

const SPRING = { type: "spring" as const, stiffness: 380, damping: 39 };
/** When each step of the order's life happens, in ms after load. */
const TIMELINE = [500, 1700, 2800, 4200, 5300];
const START_MONEY = 8960;
const TOTAL = 185;

/** Clay icons around the phone; each arrives with the step it stands for. */
const CLAY = [
  { src: "steaming_bowl", size: 116, left: -104, top: 70, rotate: -10, at: 1 },
  { src: "money_with_wings", size: 104, left: 268, top: 150, rotate: 12, at: 3 },
  { src: "bellhop_bell", size: 96, left: -84, top: 430, rotate: 6, at: 4 },
  { src: "party_popper", size: 84, left: 280, top: 500, rotate: 14, at: 5 }
];

const LINES = [
  { text: "Orders in.", at: 1 },
  { text: "Money in.", at: 3 },
  { text: "Customers back.", at: 5 }
];

function useHeroPhase() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const timers = TIMELINE.map((at, i) => window.setTimeout(() => setPhase(i + 1), at));
    return () => timers.forEach(clearTimeout);
  }, [reduce]);
  return reduce ? 5 : phase;
}

function Money({ phase }: { phase: number }) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(START_MONEY);
  useEffect(() => {
    if (phase < 3 || reduce) return;
    const controls = animate(START_MONEY, START_MONEY + TOTAL, { duration: 0.9, ease: [0.2, 0.8, 0.2, 1], onUpdate: (v) => setValue(Math.round(v)) });
    return () => controls.stop();
  }, [phase, reduce]);
  const shown = reduce ? (phase >= 3 ? START_MONEY + TOTAL : START_MONEY) : value;
  return <>₹{shown.toLocaleString("en-IN")}</>;
}

/**
 * The page's one orchestrated moment: order #142's life on the owner's phone, once, on load.
 * It arrives, is accepted, is paid by UPI, is ready, and Kavya hears on WhatsApp; the headline
 * lights line by line as it goes.
 */
export function Hero() {
  const phase = useHeroPhase();
  const reduce = useReducedMotion();
  return (
    <section className="s-hero">
      <div className="s-hero-copy">
        <p className="s-hero-eyebrow">
          <WhenOpen
            before={
              <span>
                <Opening />
              </span>
            }
          >
            <span className="live still" />
            <span className="only-wide">
              <InCities>Now onboarding shops in</InCities>
            </span>
            <span className="only-narrow">
              <InCities>Now onboarding in</InCities>
            </span>
          </WhenOpen>
        </p>
        <h1 className="d">
          {LINES.map((l) => (
            <span key={l.text} data-lit={phase >= l.at}>
              {l.text}
            </span>
          ))}
        </h1>
        <p className="s-hero-lead">
          <span className="only-wide">VyapaarMate gives your shop its own order link, UPI payments and WhatsApp updates. Everything shows up live on your phone and your counter screen, together.</span>
          <span className="only-narrow">Your shop&apos;s own order link, UPI payments and WhatsApp updates, live on your phone and counter screen</span>
        </p>
        <div className="s-hero-ctas">
          <StartLink className="btn signal lg" href="/demo" before="Pre-register your shop">
            Try the live demo
          </StartLink>
          <StartLink className="btn out lg" href="/join" who="customer" before="I'm a customer">
            Register your shop
          </StartLink>
        </div>
        <p className="muted only-wide" style={{ fontSize: 15, marginTop: 16 }}>
          <WhenOpen before="Pre-registering is free and takes about a minute">Free demo with a sample tiffin centre. No card needed.</WhenOpen>
        </p>
      </div>
      <HeroStage phase={phase} reduce={!!reduce} />
    </section>
  );
}

function HeroStage({ phase, reduce }: { phase: number; reduce: boolean }) {
  const pop = (on: boolean, rotate: number) => ({ opacity: on ? 1 : 0, scale: on ? 1 : 0.6, rotate: on ? rotate : rotate - 20 });
  return (
    <div className="s-hero-stage">
      <div className="s-hero-phone">
        {CLAY.map((c, i) => (
          <motion.img
            key={c.src}
            src={`/clay/${c.src}.png`}
            alt=""
            width={c.size}
            height={c.size}
            data-n={i}
            className={`s-clay${i > 1 ? " s-wide-clay" : ""}`}
            style={{ width: c.size, height: c.size, left: c.left, top: c.top }}
            initial={false}
            animate={pop(phase >= c.at, c.rotate)}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 35 }}
          />
        ))}
        <div className="s-hp-frame">
          <div className="s-hp-screen" role="img" aria-label="The owner's phone: order #142 from Kavya Rao arrives, is paid ₹185 by UPI, is ready for pickup, and Kavya gets a WhatsApp update.">
            <div className="s-hp-head">
              <div className="board">
                <span className="loc" style={{ fontSize: 15 }}>
                  శ్రీ సాయి టిఫిన్స్
                </span>
                <span className="en" style={{ fontSize: 14 }}>
                  Sri Sai Tiffins
                </span>
              </div>
              <span style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 600 }}>
                <span className="live" />
                Live
              </span>
            </div>
            <div className="s-hp-panels" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 8, marginTop: 14 }}>
              <div className="panel" style={{ padding: "10px 12px" }}>
                <p style={{ fontSize: 12 }} className="muted">
                  Money in today
                </p>
                <p className="num leaf" style={{ fontSize: 28, lineHeight: 1 }}>
                  <Money phase={phase} />
                </p>
              </div>
              <div className="panel" style={{ padding: "10px 12px" }}>
                <p style={{ fontSize: 12 }} className="muted">
                  Orders today
                </p>
                <p className="num" style={{ fontSize: 28, lineHeight: 1 }}>
                  {phase >= 1 ? 48 : 47}
                </p>
              </div>
            </div>
            <p className="s-hp-waiting muted" style={{ fontSize: 13, fontWeight: 600, marginTop: 16 }}>
              Waiting at the counter
            </p>
            <AnimatePresence initial={false} mode="popLayout">
              {phase >= 1 ? (
                <motion.div
                  key="slip"
                  className="slip"
                  style={{ padding: 12, marginTop: 8 }}
                  initial={reduce ? false : { y: -60, opacity: 0, rotate: -2 }}
                  animate={{ y: 0, opacity: 1, rotate: 0 }}
                  transition={SPRING}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span className="num" style={{ fontSize: 24 }}>
                      #142
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 600 }} className="muted">
                      Pickup, just now
                    </span>
                  </div>
                  <p style={{ fontSize: 15, fontWeight: 600 }}>Kavya Rao</p>
                  <div className="s-hp-lines">
                    <p style={{ fontSize: 14, display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                      <span className="veg" />
                      Masala dosa
                      <span className="num" style={{ marginLeft: "auto" }}>
                        ×2
                      </span>
                    </p>
                    <p style={{ fontSize: 14, display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
                      <span className="veg" />
                      Filter coffee
                      <span className="num" style={{ marginLeft: "auto" }}>
                        ×1
                      </span>
                    </p>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
                    <span className="num" style={{ fontSize: 20 }}>
                      ₹185
                    </span>
                    <AnimatePresence initial={false} mode="wait">
                      <motion.span
                        key={phase < 2 ? "accept" : phase < 4 ? "prep" : "ready"}
                        initial={reduce ? false : { opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className={phase < 2 ? "btn signal sm" : `chip ${phase < 4 ? "wait" : "ok"}`}
                        style={phase < 2 ? { minHeight: 34, pointerEvents: "none" } : { height: 36 }}
                      >
                        {phase < 2 ? "Accept order" : phase < 4 ? "Preparing" : "Ready for pickup"}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </motion.div>
              ) : (
                <motion.p key="empty" className="s-hp-empty" exit={{ opacity: 0 }}>
                  New orders appear here the moment customers place them.
                </motion.p>
              )}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {phase >= 3 && (
                <motion.div
                  key="sound"
                  className="s-hp-soundbox"
                  initial={reduce ? false : { y: -24, opacity: 0, scale: 0.96 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 41 }}
                >
                  <span className="live" style={{ width: 14, height: 14 }} />
                  <span>
                    <span className="num" style={{ fontSize: 22, display: "block", lineHeight: 1.1 }}>
                      ₹185 received
                    </span>
                    <span className="s-hp-sound-sub">UPI to your bank, order #142</span>
                  </span>
                </motion.div>
              )}
              {phase >= 5 && (
                <motion.div
                  key="wa"
                  className="s-hp-wa"
                  style={{ margin: "12px 0 0 24px", background: "#e7f8e5", borderRadius: "14px 14px 4px 14px", padding: "10px 12px" }}
                  initial={reduce ? false : { y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 360, damping: 38 }}
                >
                  <p style={{ fontSize: 12, fontWeight: 600 }} className="leaf">
                    Sent to Kavya on WhatsApp
                  </p>
                  <p style={{ fontSize: 14, lineHeight: 1.35, marginTop: 2 }}>Sri Sai Tiffins: order #142 is ready for pickup</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <WhenOpen>
        <Link className="s-hero-test" style={{ fontWeight: 600, fontSize: 15, textUnderlineOffset: 4 }} href="/demo/s/sri-sai-tiffins">
          Send a test order
        </Link>
      </WhenOpen>
    </div>
  );
}
