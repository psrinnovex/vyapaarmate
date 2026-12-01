"use client";

import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { useRef, useState, type ReactNode } from "react";

type Row = { kind: "slip" | "panel"; lead?: string; text: string; tail?: ReactNode };

const START = 6 * 60;
const END = 24 * 60;

const MOMENTS = [
  {
    at: 9 * 60,
    time: "9:00 am",
    title: "Put your link where customers already are",
    short: "Share your link",
    text: "A page and a QR standee for the counter. Share the link on your WhatsApp status; customers order with nothing to install."
  },
  {
    at: 12 * 60 + 30,
    time: "12:30 pm",
    title: "Orders line up in the order they came",
    short: "Orders line up in the order they came",
    text: "Each new order rings once on your phone and counter screen. One tap accepts it and tells the customer."
  },
  {
    at: 13 * 60 + 5,
    time: "1:05 pm",
    title: "Money lands, matched to its order",
    short: "Money lands, matched to its order",
    text: "Each UPI payment shows up next to its order, in your own bank. Cash is one tap. Nothing to match at night."
  },
  {
    at: 18 * 60 + 15,
    time: "6:15 pm",
    title: "Customers hear from you on WhatsApp",
    short: "Customers hear from you on WhatsApp",
    text: "Customers who agreed get one message when their order is ready, and hear about offers only if they said yes."
  },
  {
    at: 22 * 60,
    time: "10:00 pm",
    title: "Close the day in a minute",
    short: "Close the day in a minute",
    text: "See what sold and what came in by UPI and cash, then close the day. Mitra has tomorrow's prep list ready by morning."
  }
];

function clock(minutes: number) {
  const m = Math.round(minutes / 5) * 5;
  const h24 = Math.floor(m / 60) % 24;
  const mm = String(m % 60).padStart(2, "0");
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${h24 < 12 ? "am" : "pm"}`;
}

/** Where the day is for a scroll position: hold at each moment while it is read, then move on. */
function minutesAt(p: number) {
  const n = MOMENTS.length;
  const x = Math.min(n - 1, Math.max(0, p * n - 0.5));
  const i = Math.floor(x);
  const f = x - i;
  const next = MOMENTS[Math.min(n - 1, i + 1)].at;
  const hold = 0.55;
  const t = f < hold ? 0 : (f - hold) / (1 - hold);
  return MOMENTS[i].at + (next - MOMENTS[i].at) * t;
}

/**
 * W01 "A day at the counter": a sticky stage answers the page scroll. The clock moves through the
 * day and the screen shows that moment; the orders in it can be accepted.
 */
export function DayStory() {
  const list = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 70%", "end 45%"] });
  const [minutes, setMinutes] = useState(MOMENTS[1].at);
  const [active, setActive] = useState(1);
  const [touched, setTouched] = useState(false);
  useMotionValueEvent(scrollYProgress, "change", (p) => {
    setTouched(true);
    const m = minutesAt(p);
    setMinutes(m);
    let i = 0;
    MOMENTS.forEach((mo, k) => {
      if (m >= mo.at - 1) i = k;
    });
    setActive(i);
  });
  const shown = touched ? active : 1;
  const pct = ((touched ? minutes : MOMENTS[1].at) - START) / (END - START);
  const moment = MOMENTS[shown];

  return (
    <div className="s-day">
      <div className="s-day-intro">
        <h2 className="d" style={{ fontSize: "clamp(40px, 5.5vw, 76px)" }}>
          A day at the counter
        </h2>
        <p className="muted" style={{ fontSize: 18, marginTop: 18, maxWidth: 520 }}>
          Five moments from a tiffin centre&apos;s day. As you scroll, the clock moves and the phone shows that moment.
        </p>
      </div>
      <ol ref={list} className="s-day-list">
        {MOMENTS.map((m, i) => (
          <li key={m.time} data-on={i === shown} data-past={i <= shown}>
            <p className="num s-day-time">{m.time}</p>
            <p className="d s-day-title" style={{ fontSize: 30, fontStretch: "104%", marginTop: 4 }}>
              {m.title}
            </p>
            <p className="s-day-text">{m.text}</p>
          </li>
        ))}
      </ol>
      <div className="s-day-stage" aria-live="polite">
        <div className="s-day-clock">
          <p className="hint" style={{ fontWeight: 600 }}>
            Time at the shop
          </p>
          <p className="num s-day-now">{clock(touched ? minutes : MOMENTS[1].at)}</p>
          <div className="s-day-track" aria-hidden>
            <span className="s-day-knob" style={{ left: `${pct * 100}%` }} />
          </div>
          <div className="s-day-ends muted" style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span>6 am</span>
            <span>Midnight</span>
          </div>
          <p className="s-day-title-short">{moment.short}</p>
        </div>
        <div className="s-day-screen">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={shown}
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <Screen index={shown} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function Card({ title, chip, rows, children }: { title: string; chip?: ReactNode; rows: Row[]; children?: ReactNode }) {
  return (
    <div className="card s-day-card">
      <div className="s-dc-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span className="d s-dc-title">{title}</span>
        {chip}
      </div>
      {rows.map((r) => (
        <div key={r.text} className={`${r.kind} s-dc-row`}>
          <span>
            {r.lead && <span className="num">{r.lead}</span>} {r.text}
          </span>
          {r.tail && <span className="s-dc-tail">{r.tail}</span>}
        </div>
      ))}
      {children}
    </div>
  );
}

function Screen({ index }: { index: number }) {
  const [accepted, setAccepted] = useState<string[]>([]);
  const [closed, setClosed] = useState(false);
  if (index === 0)
    return (
      <Card
        title="Your shop link"
        chip={<span className="chip ok">Live</span>}
        rows={[
          { kind: "slip", text: "Shared on your WhatsApp status", tail: <span className="chip ok">Sent</span> },
          { kind: "panel", text: "QR standee at the counter", tail: <span className="chip">Printed</span> },
          { kind: "panel", text: "Menu: 9 items, prices in ₹", tail: <span className="chip">Ready</span> }
        ]}
      />
    );
  if (index === 1) {
    const waiting = [
      ["#140", "Fathima Begum"],
      ["#141", "Suresh Naidu"]
    ];
    const fresh = 3 - accepted.length;
    return (
      <Card
        title="Waiting"
        chip={<span className={`chip ${fresh ? "new" : "ok"}`}>{fresh ? `${fresh} new` : "All accepted"}</span>}
        rows={[
          { kind: "panel", lead: "#139", text: "Anil Reddy", tail: <span className="chip wait">Preparing</span> },
          ...waiting.map(([token, name]): Row => ({
            kind: accepted.includes(token) ? "panel" : "slip",
            lead: token,
            text: name,
            tail: accepted.includes(token) ? (
              <span className="chip wait">Preparing</span>
            ) : (
              <button className="btn signal sm" type="button" onClick={() => setAccepted((a) => [...a, token])}>
                Accept order
              </button>
            )
          }))
        ]}
      />
    );
  }
  if (index === 2)
    return (
      <Card
        title="Money in"
        chip={<span className="chip ok">₹9,145 today</span>}
        rows={[
          { kind: "slip", lead: "₹185", text: "UPI for #142", tail: <span className="chip ok">Matched</span> },
          { kind: "panel", lead: "₹120", text: "Cash for #139", tail: <span className="chip">Cash</span> },
          { kind: "panel", lead: "₹240", text: "UPI for #141", tail: <span className="chip ok">Matched</span> }
        ]}
      />
    );
  if (index === 3)
    return (
      <Card title="WhatsApp" chip={<span className="chip ok">12 sent</span>} rows={[]}>
        <div className="s-dc-bubble">
          <p className="leaf" style={{ fontWeight: 600, fontSize: "0.86em" }}>
            Sent to Divya, delivered
          </p>
          Sri Sai Tiffins: order #151 is ready for pickup.
        </div>
        <div className="s-dc-bubble">
          <p className="leaf" style={{ fontWeight: 600, fontSize: "0.86em" }}>
            Offer to 8 regulars who said yes
          </p>
          Evening dosa is on till 9 pm. Order ahead and skip the line.
        </div>
      </Card>
    );
  return (
    <Card
      title="Today"
      chip={<span className={`chip ${closed ? "ok" : ""}`}>{closed ? "Day closed" : "Open"}</span>}
      rows={[
        { kind: "panel", lead: "48", text: "orders" },
        { kind: "panel", lead: "₹7,905", text: "by UPI" },
        { kind: "panel", lead: "₹1,240", text: "in cash" }
      ]}
    >
      <button className={`btn ${closed ? "out" : "ink"} sm s-dc-tail`} type="button" onClick={() => setClosed((c) => !c)} aria-pressed={closed}>
        {closed ? "Open the day again" : "Close the day"}
      </button>
    </Card>
  );
}
