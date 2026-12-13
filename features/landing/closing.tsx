"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { clsx } from "clsx";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ButtonLink } from "@/ui/button";
import { Standee } from "@/ui/brand";
import { Segmented } from "@/ui/kit";
import { pricingPlans, pricingPolicy } from "@/lib/constants";
import { launchOffer } from "@/lib/launch-policy";
import { count } from "@/features/sync/format";

const rupees = (value: number) => `₹${count(value)}`;

export function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="border-t border-rule">
      <div className="mx-auto max-w-[1240px] px-4 py-20 sm:px-6 md:py-28">
        <h2 id="pricing-title" className="font-display text-[clamp(2.5rem,7vw,4.75rem)] font-[780] leading-[0.98] [font-stretch:100%] md:[font-stretch:108%]">
          One monthly plan. No percentage of your sales.
        </h2>
        <p className="mt-5 max-w-2xl text-[18px] text-smoke">
          Prices are per shop, per month, before GST. Setup is a one-time {pricingPolicy.setupFeeRange}, depending on how big your menu is and the WhatsApp and payment setup you need. {pricingPolicy.passThroughLabel}
        </p>
        {launchOffer.publiclyAdvertised && <p className="mt-3 max-w-2xl text-[16px] font-semibold text-leaf">{pricingPolicy.recommendation}</p>}

        <div className="mt-12 grid border-y-2 border-ink md:grid-cols-2">
          {pricingPlans.map((plan, index) => (
            <article key={plan.id} className={clsx("grid content-start gap-5 py-8 md:px-8", index === 0 ? "md:border-r md:border-rule md:pl-0" : "border-t border-rule md:border-t-0 md:pr-0")}>
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-display text-[34px] font-bold [font-stretch:108%]">{plan.name}</h3>
                <p className="text-right">
                  <span className="num text-[48px] leading-none">{rupees(plan.price)}</span>
                  <span className="block text-[14px] text-smoke">a month{plan.listPrice !== plan.price ? `, usually ${rupees(plan.listPrice)}` : ""}</span>
                </p>
              </div>
              <p className="text-[17px] leading-relaxed">{plan.description}</p>
              <ul className="grid gap-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2.5 text-[16px] leading-snug">
                    <span className="mt-2 size-2 shrink-0 rounded-[2px] bg-signal" aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
              <ButtonLink href={`/register?plan=${plan.id}`} tone={index === 1 ? "signal" : "outline"} size="md" className="mt-2 w-fit">
                Start with {plan.name}
              </ButtonLink>
            </article>
          ))}
        </div>

        <BreakEven />
      </div>
    </section>
  );
}

function RollingNumber({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const motionValue = useMotionValue(value);
  const text = useTransform(motionValue, (v) => count(Math.round(v)));
  useEffect(() => {
    const controls = animate(motionValue, value, { duration: reduce ? 0 : 0.5, ease: [0.2, 0.8, 0.2, 1] });
    return () => controls.stop();
  }, [value, motionValue, reduce]);
  return <motion.span>{text}</motion.span>;
}

/** How many extra orders a month pay for the plan, from the owner's own numbers. */
function BreakEven() {
  const [plan, setPlan] = useState<"STARTER" | "PRO">("PRO");
  const [order, setOrder] = useState(180);
  const [margin, setMargin] = useState(30);
  const price = pricingPlans.find((p) => p.id === plan)?.price ?? 0;
  const perOrder = (order * margin) / 100;
  const needed = perOrder > 0 ? Math.ceil(price / perOrder) : 0;

  return (
    <div className="mt-14 grid gap-8 rounded-stage bg-counter p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-10">
      <div className="grid content-start gap-6">
        <div>
          <h3 className="font-display text-[30px] font-bold leading-tight [font-stretch:106%]">Will it pay for itself?</h3>
          <p className="mt-2 text-[16px] text-smoke">Put in your own numbers. Nothing is saved.</p>
        </div>
        <Segmented
          label="Plan"
          value={plan}
          onChange={setPlan}
          options={[
            { value: "STARTER", label: "Starter" },
            { value: "PRO", label: "Pro" }
          ]}
          className="w-fit bg-paper"
        />
        <label className="grid gap-2">
          <span className="flex items-baseline justify-between text-[15px] font-semibold">
            Average order
            <span className="num text-[24px]">{rupees(order)}</span>
          </span>
          <input type="range" min={40} max={1500} step={10} value={order} onChange={(e) => setOrder(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-[#000]" />
        </label>
        <label className="grid gap-2">
          <span className="flex items-baseline justify-between text-[15px] font-semibold">
            What you keep from each order
            <span className="num text-[24px]">{margin}%</span>
          </span>
          <input type="range" min={5} max={70} step={1} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-[#000]" />
        </label>
      </div>
      <div className="grid content-center rounded-[20px] bg-ink p-6 text-paper md:p-8" aria-live="polite">
        <p className="text-[16px] text-night-muted">Extra orders a month that cover {plan === "PRO" ? "Pro" : "Starter"}</p>
        <p className="num mt-2 text-[96px] leading-[0.9] text-signal">
          <RollingNumber value={needed} />
        </p>
        <p className="mt-4 text-[16px] leading-relaxed">
          That is about {needed <= 30 ? `${Math.max(1, Math.round(needed / 4))} a week` : `${Math.ceil(needed / 30)} a day`}. You keep {rupees(Math.round(perOrder))} from an average order, and the plan costs {rupees(price)} a month before GST.
        </p>
      </div>
    </div>
  );
}

const questions = [
  {
    q: "Do my customers need to install an app?",
    a: "No. They open your link or scan the QR at your counter, and your menu opens in their phone's browser. They can pay with any UPI app."
  },
  {
    q: "How does UPI money reach my bank?",
    a: "UPI goes straight to your own UPI ID. Online payments go through your own Cashfree account, a payment gateway regulated by the RBI, and settle into your bank on Cashfree's schedule. Cashfree charges its own fee; VyapaarMate takes nothing from it. Cash orders are marked paid with one tap."
  },
  {
    q: "What happens when the internet drops at the shop?",
    a: "The app keeps working with what it already has. Changes you make, like accepting an order or marking an item sold out, are saved on the device and sent the moment you are back online. New orders reach you once your connection returns."
  },
  {
    q: "Who gets WhatsApp messages from my shop?",
    a: "Only customers who said yes to order updates when they ordered. Offers need a separate yes. WhatsApp's own message charges are passed on at cost."
  },
  {
    q: "Can I use my own language?",
    a: "Your shop name and menu can be in Telugu, Kannada, Hindi or any language you type. The app's own screens are in English for now; Telugu, Kannada and Hindi are being added."
  },
  {
    q: "What about my customers' data?",
    a: "Your shop's data is yours to export. Customer phone numbers are used for their orders and the updates they agreed to, as the Digital Personal Data Protection Act requires. You can delete your account and data at any time."
  },
  {
    q: "Can I stop anytime?",
    a: "Yes. Plans are monthly. Cancel from the app, and download your customer list and sales before you go."
  }
];

export function Questions() {
  return (
    <section id="questions" aria-labelledby="questions-title" className="border-t border-rule">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-20 sm:px-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:py-28">
        <div>
          <h2 id="questions-title" className="font-display text-[clamp(2.5rem,6vw,4.25rem)] font-[780] leading-[0.98] [font-stretch:104%]">
            Questions owners ask
          </h2>
          <p className="mt-5 max-w-sm text-[18px] text-smoke">
            Something else? Write to{" "}
            <a href="mailto:support@pshrinnovex.com" className="font-semibold text-ink underline underline-offset-4">
              support@pshrinnovex.com
            </a>
            .
          </p>
        </div>
        <div className="border-t-2 border-ink">
          {questions.map((item) => (
            <details key={item.q} className="group border-b border-rule">
              <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 py-4 font-display text-[21px] font-semibold leading-snug [font-stretch:102%] [&::-webkit-details-marker]:hidden">
                <span className="flex-1">{item.q}</span>
                <Plus className="size-6 shrink-0 transition-transform duration-200 group-open:rotate-45" aria-hidden />
              </summary>
              <p className="max-w-2xl pb-6 text-[17px] leading-[1.65]">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCall() {
  const reduce = useReducedMotion();
  const card = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduce || event.pointerType !== "mouse" || !card.current) return;
    const box = card.current.getBoundingClientRect();
    setTilt({ x: ((event.clientY - box.top) / box.height - 0.5) * -10, y: ((event.clientX - box.left) / box.width - 0.5) * 12 });
  };
  return (
    <section aria-labelledby="final-title" className="border-t border-rule bg-counter">
      <div className="mx-auto grid max-w-[1240px] items-center gap-14 px-4 py-20 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:py-28">
        <div>
          <h2 id="final-title" className="font-display text-[clamp(2.75rem,8vw,5.5rem)] font-[790] leading-[0.95] [font-stretch:96%] md:[font-stretch:108%]">
            Open your counter today.
          </h2>
          <p className="mt-6 max-w-xl text-[19px] leading-[1.55]">Register your shop in about five minutes. Our team checks your details, sets up your menu with you, and your link goes live.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/register" size="lg">
              Register your shop
            </ButtonLink>
            <ButtonLink href="/dashboard" size="lg" tone="outline">
              Try the live demo
            </ButtonLink>
          </div>
        </div>
        <div ref={card} onPointerMove={onMove} onPointerLeave={() => setTilt({ x: 0, y: 0 })} className="mx-auto pb-4 [perspective:900px]">
          <div style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }} className="transition-transform duration-200 ease-out [transform-style:preserve-3d]">
            <Standee shop="Sri Sai Tiffins" url="https://www.vyapaarmate.com/b/sri-sai-tiffins" note="This one opens our sample tiffin centre. Yours will open your shop." />
          </div>
        </div>
      </div>
    </section>
  );
}
