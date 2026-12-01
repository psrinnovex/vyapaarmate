"use client";

import { AnimatePresence, animate, motion, useInView, useReducedMotion } from "framer-motion";
import { clsx } from "clsx";
import { useEffect, useRef, useState } from "react";
import { Check as Tick, MessageCircle, Repeat2 } from "lucide-react";
import { Button, ButtonLink } from "@/ui/button";
import { PhoneFrame } from "@/ui/device";
import { FoodMark, LiveDot } from "@/ui/kit";
import { Signboard } from "@/ui/brand";
import { inr } from "@/features/sync/format";
import { launchMarket, launchMarketRestricted } from "@/lib/launch-policy";

type Script = { token: number; name: string; first: string; visits: number; lines: [string, number, number][] };

const scripts: Script[] = [
  { token: 142, name: "Kavya Rao", first: "Kavya", visits: 14, lines: [["Masala dosa", 2, 80], ["Filter coffee", 1, 25]] },
  { token: 143, name: "Imran Khan", first: "Imran", visits: 6, lines: [["Idli (2)", 2, 40], ["Medu vada (2)", 1, 45]] },
  { token: 144, name: "Divya Teja", first: "Divya", visits: 9, lines: [["Pesarattu upma", 1, 90], ["Ginger tea", 2, 20]] }
];

const TIMELINE = [700, 2300, 3800, 5400, 7000];
const START_MONEY = 896_000;

/** The page's one orchestrated moment: a real order's life on the owner's phone, lighting the headline as it goes. */
export function Hero() {
  const reduce = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage, { once: true, amount: 0.4 });
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState(0);
  const [money, setMoney] = useState(START_MONEY);
  const [served, setServed] = useState(0);
  const script = scripts[run % scripts.length];
  const total = script.lines.reduce((sum, [, qty, price]) => sum + qty * price * 100, 0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      const done = setTimeout(() => setPhase(5), 0);
      return () => clearTimeout(done);
    }
    const timers = [setTimeout(() => setPhase(0), 0), ...TIMELINE.map((at, index) => setTimeout(() => setPhase(index + 1), at))];
    return () => timers.forEach(clearTimeout);
  }, [inView, run, reduce]);

  useEffect(() => {
    if (phase !== 3) return;
    const from = START_MONEY + served;
    const controls = animate(from, from + total, { duration: reduce ? 0 : 0.9, ease: [0.2, 0.8, 0.2, 1], onUpdate: (v) => setMoney(Math.round(v)) });
    const count = setTimeout(() => setServed((s) => s + total), 0);
    return () => {
      controls.stop();
      clearTimeout(count);
    };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const lines = [
    { text: "Orders in.", lit: phase >= 1 },
    { text: "Money in.", lit: phase >= 3 },
    { text: "Customers back.", lit: phase >= 5 }
  ];

  return (
    <section aria-labelledby="hero-title" className="relative overflow-x-clip">
      <div className="mx-auto grid max-w-[1240px] gap-12 px-4 pb-16 pt-10 sm:px-6 md:pt-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center lg:gap-10 lg:pb-24">
        <div>
          <p className="mb-6 flex items-center gap-2.5 text-[15px] font-medium text-smoke">
            <LiveDot />
            {launchMarketRestricted ? `Now onboarding shops in ${launchMarket.displayName}` : "For local shops across India"}
          </p>
          <h1 id="hero-title" className="font-display text-[13.6vw] font-[790] leading-[0.94] tracking-[-0.015em] [font-stretch:88%] md:text-[9vw] md:[font-stretch:100%] lg:text-[min(6.6vw,6rem)] lg:[font-stretch:110%]">
            {lines.map((line) => (
              <span key={line.text} className={clsx("block transition-colors duration-500 ease-out", line.lit ? "text-ink" : "text-[#878e84]")}>
                {line.text}
              </span>
            ))}
          </h1>
          <p className="mt-7 max-w-[34rem] text-[18px] leading-[1.55] text-ink md:text-[20px]">
            VyapaarMate gives your shop its own order link, UPI payments and WhatsApp updates. Everything shows up live on your phone and computer, together.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <ButtonLink href="/dashboard" size="lg">
              Try the live demo
            </ButtonLink>
            <ButtonLink href="/register" size="lg" tone="outline">
              Register your shop
            </ButtonLink>
          </div>
          <p className="mt-4 text-[15px] text-smoke">Free demo with a sample tiffin centre. No card needed.</p>
        </div>

        <div ref={stage} className="relative mx-auto w-full max-w-[340px]">
          <PhoneFrame className="h-[640px] w-full" label="The shop owner's phone, showing a live order" time="12:41">
            <OwnerScreen phase={phase} script={script} money={money} ordersToday={47 + run} total={total} />
          </PhoneFrame>
          <div className="mt-5 flex items-center justify-center">
            <Button tone="ghost" size="sm" onClick={() => setRun((r) => r + 1)} disabled={phase > 0 && phase < 5} className="underline decoration-2 underline-offset-4">
              Send a test order
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function OwnerScreen({ phase, script, money, ordersToday, total }: { phase: number; script: Script; money: number; ordersToday: number; total: number }) {
  return (
    <div className="absolute inset-0 flex flex-col px-4 pb-4">
      <div className="flex items-center justify-between pt-1">
        <Signboard name="Sri Sai Tiffins" local="శ్రీ సాయి టిఫిన్స్" script="te" size="sm" />
        <span className="flex items-center gap-1.5 text-[13px] font-semibold">
          <LiveDot />
          Live
        </span>
      </div>

      <div className="mt-4 grid grid-cols-[1.4fr_1fr] gap-2">
        <div className="rounded-[12px] bg-counter px-3 py-2.5">
          <p className="text-[12px] font-medium text-smoke">Money in today</p>
          <p className={clsx("num text-[30px] leading-none transition-colors duration-300", phase === 3 ? "text-leaf" : "text-ink")}>{inr(money)}</p>
        </div>
        <div className="rounded-[12px] bg-counter px-3 py-2.5">
          <p className="text-[12px] font-medium text-smoke">Orders today</p>
          <p className="num text-[30px] leading-none">{ordersToday + (phase >= 1 ? 1 : 0)}</p>
        </div>
      </div>

      <AnimatePresence>
        {phase >= 3 && phase < 5 && (
          <motion.div
            key="soundbox"
            initial={{ y: -24, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="absolute inset-x-3 top-1 z-20 flex items-center gap-3 rounded-[16px] bg-ink px-4 py-3 text-paper shadow-float"
            role="status"
          >
            <span className="relative flex size-9 shrink-0 items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-signal/40 animate-sound-ring" />
              <span className="absolute inset-1 rounded-full bg-signal/40 animate-sound-ring [animation-delay:400ms]" />
              <span className="relative size-4 rounded-full bg-signal" />
            </span>
            <span className="leading-tight">
              <span className="num block text-[22px]">{inr(total)} received</span>
              <span className="text-[13px] text-night-muted">UPI payment for order #{script.token}</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="mt-5 text-[13px] font-semibold text-smoke">Waiting at the counter</p>
      <div className="relative mt-2 min-h-[190px]">
        <AnimatePresence mode="popLayout">
          {phase >= 1 ? (
            <motion.article
              key={script.token}
              initial={{ y: -70, opacity: 0, rotate: -2 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              exit={{ x: 60, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 26 }}
              className="rounded-[14px] border-2 border-ink bg-paper p-3.5"
            >
              <div className="flex items-baseline justify-between">
                <p className="num text-[24px] leading-none">#{script.token}</p>
                <p className="text-[13px] font-semibold text-smoke">Pickup, just now</p>
              </div>
              <p className="mt-1 text-[15px] font-semibold">{script.name}</p>
              <ul className="mt-2 grid gap-1 text-[14px]">
                {script.lines.map(([name, qty]) => (
                  <li key={name} className="flex items-center gap-2">
                    <FoodMark food="VEG" className="scale-90" />
                    <span className="flex-1">{name}</span>
                    <span className="num text-[15px]">×{qty}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="num text-[20px]">{inr(total)}</span>
                {phase < 2 ? (
                  <span className="inline-flex h-10 items-center rounded-control bg-signal px-4 font-display text-[15px] font-semibold shadow-press">Accept order</span>
                ) : (
                  <motion.span initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-flex h-10 items-center gap-1.5 rounded-control bg-done-wash px-3 text-[14px] font-semibold text-done">
                    <Tick className="size-4" strokeWidth={3} />
                    {phase >= 4 ? "Ready for pickup" : "Accepted, about 12 min"}
                  </motion.span>
                )}
              </div>
            </motion.article>
          ) : (
            <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rounded-[14px] border border-dashed border-[#c4cbc1] px-4 py-8 text-center text-[14px] text-smoke">
              New orders appear here the moment customers place them.
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-auto grid gap-2">
        <AnimatePresence>
          {phase >= 4 && (
            <motion.div key="wa" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 360, damping: 28 }} className="ml-6 rounded-[14px] rounded-br-[4px] bg-done-wash px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-done">
                <MessageCircle className="size-3.5" />
                Sent to {script.first} on WhatsApp
              </p>
              <p className="mt-1 text-[14px] leading-snug">Sri Sai Tiffins: order #{script.token} is ready for pickup.</p>
            </motion.div>
          )}
          {phase >= 5 && (
            <motion.div key="repeat" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 360, damping: 28 }} className="flex items-center gap-3 rounded-[14px] bg-ink px-3 py-3 text-paper">
              <Repeat2 className="size-5 shrink-0 text-signal" />
              <p className="flex-1 text-[14px] leading-snug">
                {script.first} has ordered <span className="num text-[16px]">{script.visits}</span> times. Send {script.first} the TIFFIN10 offer next week?
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
