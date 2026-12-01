"use client";

import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { clsx } from "clsx";
import { CheckCheck, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PhoneFrame } from "@/ui/device";
import { QrCode, Signboard } from "@/ui/brand";
import { Chip, FoodMark, LiveDot } from "@/ui/kit";

const steps = [
  {
    time: "9:00 am",
    title: "Put your link where customers already are",
    body: "Your shop gets its own page and a QR standee for the counter. Share the link on your WhatsApp status. Customers order from any phone, with nothing to install."
  },
  {
    time: "12:30 pm",
    title: "Orders line up in the order they came",
    body: "Each new order rings once and waits on your phone and your counter computer. One tap accepts it, and the customer is told at once."
  },
  {
    time: "1:05 pm",
    title: "Money lands, matched to its order",
    body: "Every UPI payment is matched to the order it pays for, and your phone can read it out like a soundbox. Cash takes one tap."
  },
  {
    time: "6:15 pm",
    title: "Customers hear from you on WhatsApp",
    body: "Accepted, ready, on the way, thank you. Updates carry your shop's name and go only to customers who said yes to them."
  },
  {
    time: "10:00 pm",
    title: "Close the day in a minute",
    body: "See what sold, when the rush came, and what ran out early, with one plain suggestion for tomorrow."
  }
];

const clockStops = [540, 540, 750, 785, 1095, 1320, 1320];

function clock(minutes: number) {
  const m = Math.round(minutes / 5) * 5;
  const h24 = Math.floor(m / 60) % 24;
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m % 60).padStart(2, "0")} ${h24 < 12 ? "am" : "pm"}`;
}

export function DayStory() {
  const reduce = useReducedMotion();
  const list = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 0.62", "end 0.62"] });
  const minutes = useTransform(scrollYProgress, [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1], clockStops);
  const label = useTransform(minutes, clock);
  const marker = useTransform(minutes, (m) => `${((m - 360) / 1080) * 100}%`);

  useEffect(() => {
    const items = list.current?.querySelectorAll<HTMLElement>("[data-step]");
    if (!items) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
      },
      { rootMargin: "-55% 0px -40% 0px" }
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <section id="day" aria-labelledby="day-title" className="border-t border-rule bg-paper">
      <div className="mx-auto max-w-[1240px] px-4 pt-20 sm:px-6 md:pt-28">
        <h2 id="day-title" className="max-w-3xl font-display text-[clamp(2.5rem,7vw,4.75rem)] font-[780] leading-[0.98] [font-stretch:100%] md:[font-stretch:108%]">
          A day at the counter
        </h2>
        <p className="mt-5 max-w-xl text-[18px] text-smoke">Five moments from a tiffin centre&apos;s day, with VyapaarMate on the owner&apos;s phone. Scroll through the day.</p>

        <div className="mt-6 grid md:mt-14 md:grid-cols-[minmax(0,1fr)_340px] md:gap-x-16 lg:gap-x-24">
          <div className="sticky top-16 z-10 -mx-4 bg-paper px-4 pb-3 pt-4 md:order-last md:top-24 md:mx-0 md:h-fit md:px-0 md:pb-24 md:pt-0">
            <div className="flex items-start gap-4 md:block">
              <div className="h-[400px] w-[200px] shrink-0 md:h-[640px] md:w-[340px]">
                <div className="origin-top-left scale-[0.625] md:scale-100">
                  <PhoneFrame className="h-[640px] w-[320px] md:w-[340px]" label="The owner's phone at this moment of the day" time={steps[active].time.replace(/ (am|pm)/, "")}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={active}
                        className="absolute inset-0"
                        initial={reduce ? false : { opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? undefined : { opacity: 0, y: -12 }}
                        transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
                      >
                        {screens[active]}
                      </motion.div>
                    </AnimatePresence>
                  </PhoneFrame>
                </div>
              </div>
              <div className="min-w-0 flex-1 pt-2 md:mt-6 md:pt-0">
                <p className="text-[13px] font-semibold text-smoke">Time at the shop</p>
                <motion.p className="num text-[44px] leading-none md:text-[56px]" aria-hidden>
                  {label}
                </motion.p>
                <div className="relative mt-3 h-1.5 rounded-full bg-counter" aria-hidden>
                  <motion.span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper bg-ink" style={{ left: marker }} />
                </div>
                <div className="mt-1.5 flex justify-between text-[12px] text-smoke" aria-hidden>
                  <span>6 am</span>
                  <span>Midnight</span>
                </div>
                <p className="mt-4 text-[15px] font-semibold md:hidden">{steps[active].title}</p>
              </div>
            </div>
          </div>

          <ol ref={list} className="relative">
            {steps.map((step, index) => (
              <li key={step.time} data-step={index} className="flex min-h-[62vh] flex-col justify-center py-10 md:min-h-[88vh]">
                <p className={clsx("num text-[26px] transition-colors duration-300", active === index ? "text-leaf" : "text-smoke")}>{step.time}</p>
                <h3 className="mt-2 max-w-lg font-display text-[clamp(1.9rem,4.2vw,3rem)] font-bold leading-[1.02] [font-stretch:104%]">{step.title}</h3>
                <p className="mt-4 max-w-md text-[18px] leading-[1.6] text-ink">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function ScreenTop({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-4 pt-1">
      <Signboard name="Sri Sai Tiffins" local="శ్రీ సాయి టిఫిన్స్" script="te" size="sm" />
      {children ?? (
        <span className="flex items-center gap-1.5 text-[13px] font-semibold">
          <LiveDot />
          Live
        </span>
      )}
    </div>
  );
}

const drop = (index: number) => ({
  initial: { y: -30, opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: { type: "spring" as const, stiffness: 380, damping: 28, delay: 0.15 + index * 0.35 }
});

const screens: ReactNode[] = [
  // 9:00 am: share the link.
  <div key="share" className="flex h-full flex-col">
    <ScreenTop />
    <div className="mx-4 mt-5 rounded-[16px] bg-ink p-4 text-paper">
      <p className="text-[13px] text-night-muted">Your WhatsApp status</p>
      <p className="mt-2 font-display text-[24px] font-bold leading-tight [font-stretch:106%]">Hot idli and dosa from 6:30 am. Order ahead, skip the line.</p>
      <p className="mt-3 rounded-[10px] bg-night-raised px-3 py-2 text-[14px] text-signal">vyapaarmate.com/b/sri-sai-tiffins</p>
    </div>
    <div className="mx-4 mt-4 flex items-center gap-4 rounded-[16px] border border-rule p-3">
      <QrCode value="https://www.vyapaarmate.com/b/sri-sai-tiffins" label="QR code for Sri Sai Tiffins' order page" className="size-[104px] shrink-0" />
      <p className="text-[14px] leading-snug">
        <span className="font-semibold">Counter standee</span>
        <br />
        Customers scan it and the menu opens in their browser.
      </p>
    </div>
    <p className="mx-4 mt-4 text-[13px] text-smoke">Opened by 38 people this morning</p>
  </div>,

  // 12:30 pm: the queue.
  <div key="queue" className="flex h-full flex-col">
    <ScreenTop />
    <div className="mt-4 flex items-center justify-between px-4">
      <p className="font-display text-[22px] font-bold [font-stretch:104%]">Waiting</p>
      <Chip tone="info">3 new</Chip>
    </div>
    <div className="mt-3 grid gap-2.5 px-4">
      {[
        { token: 139, name: "Anil Reddy", items: "Plain dosa ×2, Filter coffee ×2", total: "₹170", state: "accepted" },
        { token: 140, name: "Fathima Begum", items: "Masala dosa ×3", total: "₹240", state: "new" },
        { token: 141, name: "Suresh Naidu", items: "Idli (2) ×2, Medu vada (2) ×1", total: "₹125", state: "new" }
      ].map((order, index) => (
        <motion.div key={order.token} {...drop(index)} className={clsx("rounded-[14px] p-3", order.state === "new" ? "border-2 border-ink" : "bg-counter")}>
          <div className="flex items-baseline justify-between">
            <span className="num text-[20px] leading-none">#{order.token}</span>
            <span className="text-[13px] font-medium text-smoke">{order.state === "new" ? "just now" : "Accepted"}</span>
          </div>
          <p className="mt-1 text-[14px] font-semibold">{order.name}</p>
          <p className="text-[13px] text-smoke">{order.items}</p>
          <div className="mt-2 flex items-center justify-between">
            <span className="num text-[18px]">{order.total}</span>
            {order.state === "new" ? (
              <span className="inline-flex h-9 items-center rounded-control bg-signal px-3 font-display text-[14px] font-semibold shadow-press">Accept order</span>
            ) : (
              <Chip tone="pending">Preparing</Chip>
            )}
          </div>
        </motion.div>
      ))}
    </div>
  </div>,

  // 1:05 pm: money matched to orders.
  <div key="money" className="flex h-full flex-col">
    <ScreenTop />
    <motion.div {...drop(0)} className="mx-3 mt-4 flex items-center gap-3 rounded-[16px] bg-ink px-4 py-3 text-paper">
      <span className="relative flex size-9 shrink-0 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-signal/40 animate-sound-ring" />
        <span className="relative size-4 rounded-full bg-signal" />
      </span>
      <span>
        <span className="num block text-[22px] leading-tight">₹240 received</span>
        <span className="text-[13px] text-night-muted">Fathima Begum paid for #140</span>
      </span>
    </motion.div>
    <div className="mx-4 mt-4 flex items-center justify-between rounded-[12px] bg-counter px-3 py-2.5">
      <span className="flex items-center gap-2 text-[14px] font-medium">
        <Volume2 className="size-4" />
        Read payments aloud
      </span>
      <Chip tone="done">On</Chip>
    </div>
    <ul className="mx-4 mt-3 divide-y divide-rule">
      {[
        ["#140", "Fathima Begum", "₹240", "UPI", "1:05 pm"],
        ["#139", "Anil Reddy", "₹170", "UPI", "1:02 pm"],
        ["#138", "Kavya Rao", "₹60", "Cash", "12:58 pm"],
        ["#137", "Ramesh Kumar", "₹125", "UPI", "12:51 pm"]
      ].map(([token, name, amount, method, at], index) => (
        <motion.li key={token} {...drop(index + 1)} className="flex items-center gap-3 py-2.5">
          <span className="num w-11 text-[16px] text-smoke">{token}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold">{name}</span>
            <span className="text-[12px] text-smoke">
              {method}, {at}
            </span>
          </span>
          <span className="num text-[18px]">{amount}</span>
        </motion.li>
      ))}
    </ul>
    <div className="mx-4 mt-auto mb-4 flex items-baseline justify-between border-t-2 border-ink pt-3">
      <span className="text-[14px] font-semibold">Money in today</span>
      <span className="num text-[28px]">₹14,260</span>
    </div>
  </div>,

  // 6:15 pm: WhatsApp updates.
  <div key="chat" className="flex h-full flex-col bg-[#f2f4f0]">
    <div className="flex items-center gap-3 bg-paper px-4 pb-3 pt-1">
      <span className="flex size-9 items-center justify-center rounded-full bg-ink font-display text-[15px] font-bold text-paper">RK</span>
      <span>
        <span className="block text-[15px] font-semibold leading-tight">Ramesh Kumar</span>
        <span className="text-[12px] text-smoke">Agreed to order updates</span>
      </span>
    </div>
    <div className="grid gap-2.5 px-3 pt-4">
      {[
        ["Sri Sai Tiffins: we got order #188. It will be ready in about 12 minutes.", "6:02 pm"],
        ["Sri Sai Tiffins: order #188 is ready for pickup.", "6:14 pm"],
        ["Sri Sai Tiffins: thank you! Order #188 is complete.", "6:15 pm"]
      ].map(([text, at], index) => (
        <motion.div key={at} {...drop(index)} className="ml-8 rounded-[14px] rounded-br-[4px] bg-paper px-3 py-2 shadow-lift">
          <p className="text-[14px] leading-snug">{text}</p>
          <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-smoke">
            {at}
            <CheckCheck className="size-3.5 text-info" />
          </p>
        </motion.div>
      ))}
    </div>
    <p className="mx-4 mb-4 mt-auto rounded-[12px] bg-paper px-3 py-2.5 text-[13px] leading-snug text-smoke">Customers who did not say yes to updates get none. Offers need a separate yes.</p>
  </div>,

  // 10:00 pm: the day report.
  <div key="close" className="flex h-full flex-col">
    <ScreenTop>
      <Chip>Closed</Chip>
    </ScreenTop>
    <div className="mx-4 mt-4 grid grid-cols-2 gap-2">
      <div className="rounded-[12px] bg-counter px-3 py-2.5">
        <p className="text-[12px] text-smoke">Money in</p>
        <p className="num text-[26px] leading-none">₹21,480</p>
      </div>
      <div className="rounded-[12px] bg-counter px-3 py-2.5">
        <p className="text-[12px] text-smoke">Orders</p>
        <p className="num text-[26px] leading-none">186</p>
      </div>
    </div>
    <p className="mx-4 mt-4 text-[13px] font-semibold text-smoke">Orders by hour</p>
    <div className="mx-4 mt-2 flex h-24 items-end gap-[3px]" aria-hidden>
      {[3, 9, 22, 28, 19, 11, 8, 6, 10, 7, 4, 3, 5, 9, 14, 12, 7].map((h, index) => (
        <motion.span key={index} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.1 + index * 0.03, duration: 0.4 }} className={clsx("flex-1 origin-bottom rounded-t-[3px]", h >= 22 ? "bg-ink" : "bg-[#c4cbc1]")} style={{ height: `${(h / 28) * 100}%` }} />
      ))}
    </div>
    <div className="mx-4 mt-1 flex justify-between text-[11px] text-smoke">
      <span>6 am</span>
      <span>Busiest 8 to 9 am</span>
      <span>10 pm</span>
    </div>
    <div className="mx-4 mt-4 flex items-center gap-2 text-[14px]">
      <FoodMark food="VEG" />
      <span className="flex-1">Top seller: Masala dosa</span>
      <span className="num text-[16px]">64</span>
    </div>
    <motion.div {...drop(1)} className="mx-4 mb-4 mt-auto rounded-[14px] border-2 border-ink p-3">
      <p className="text-[13px] font-semibold text-leaf">Tip for tomorrow</p>
      <p className="mt-1 text-[14px] leading-snug">Masala dosa sold out by 11:20 am on 4 of the last 7 days. Plan for about 20 more.</p>
    </motion.div>
  </div>
];
