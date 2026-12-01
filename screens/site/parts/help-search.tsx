"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ChipFilter, Icon, Inp, useShortcuts } from "@/ui/vm";
import { ARTICLES, TOPICS, type Audience } from "./help-articles";

type Entry = { title: string; href: string; topic: string; for: Audience[]; text: string };

const PAGES: Entry[] = [
  { title: "Refunds and cancellations", href: "/refunds", topic: "payments", for: ["customer", "shop"], text: "refund cancel money back return" },
  { title: "Delete your account", href: "/delete-account", topic: "account", for: ["customer", "shop"], text: "delete account remove" },
  { title: "Raise a complaint", href: "/complaints", topic: "privacy", for: ["customer", "shop"], text: "complaint grievance ticket problem" },
  { title: "Privacy notice", href: "/privacy", topic: "privacy", for: ["customer", "shop"], text: "privacy data rights consent dpdp" },
  { title: "Pricing and plans", href: "/pricing", topic: "shop", for: ["shop"], text: "price plan cost growth pro free gst commission" }
];

const ENTRIES: Entry[] = [
  ...ARTICLES.map((a) => ({
    title: a.title,
    href: `/help/${a.slug}`,
    topic: a.topic,
    for: a.for,
    text: [a.words, ...a.body.map((b) => ("p" in b ? b.p : "h" in b ? b.h : b.ol.join(" ")))].join(" ")
  })),
  ...PAGES
];

const AUDIENCE: Audience[] = ["customer", "shop"];

/** W09 search and topics: typing filters articles; the chips choose customer or shop answers. "/" jumps to search. */
export function HelpSearch() {
  const [q, setQ] = useState("");
  const [who, setWho] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useShortcuts({ "/": () => input.current?.focus() });
  const audience = AUDIENCE[who];
  const query = q.toLowerCase().trim();
  const words = query.split(/\s+/).filter(Boolean);
  const results = useMemo(() => {
    const words = query.split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return ENTRIES.filter((e) => e.for.includes(audience))
      .map((e) => {
        const topic = TOPICS.find((t) => t.id === e.topic);
        const hay = `${e.title} ${topic?.title ?? ""} ${topic?.hint ?? ""} ${e.text}`.toLowerCase();
        const title = e.title.toLowerCase();
        const hits = words.every((w) => hay.includes(w) || (w.length > 4 && hay.includes(w.slice(0, -1))));
        return hits ? { e, topic, score: words.filter((w) => title.includes(w)).length } : null;
      })
      .filter((r): r is NonNullable<typeof r> => !!r)
      .sort((a, b) => b.score - a.score);
  }, [query, audience]);
  const topics = TOPICS.filter((t) => t.for.includes(audience));

  return (
    <>
      <section>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "64px 24px 32px" }}>
          <h1 className="d" style={{ fontSize: "clamp(40px, 7vw, 64px)", textAlign: "center" }}>
            How can we help?
          </h1>
          <div style={{ maxWidth: 640, margin: "24px auto 0" }} role="search">
            <label className="lbl">
              <span className="sr-only">Search help</span>
              <Inp
                ref={input as React.Ref<HTMLInputElement>}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && q) {
                    e.preventDefault();
                    setQ("");
                  }
                }}
                placeholder="Search, like refund or OTP"
                type="search"
                enterKeyHint="search"
                aria-controls="help-results"
                style={{ height: 56, gap: 8 }}
                pre={<Icon name="search" size={20} />}
                post={
                  q ? (
                    <button type="button" aria-label="Clear search" onClick={() => setQ("")} style={{ border: 0, background: "none", display: "flex", padding: 4 }}>
                      <Icon name="close" size={18} />
                    </button>
                  ) : (
                    <kbd className="key" title="Press / to search">
                      /
                    </kbd>
                  )
                }
              />
            </label>
          </div>
          <ChipFilter label="Answers for" index={who} onChange={setWho} items={[{ label: "I'm a customer" }, { label: "I run a shop" }]} style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 14 }} />
        </div>
      </section>
      <section>
        <div id="help-results" style={{ maxWidth: 1240, margin: "0 auto", padding: "8px 24px 0" }}>
          {words.length ? (
            <div style={{ maxWidth: 720, margin: "0 auto" }}>
              <p className="muted" role="status" style={{ fontSize: 15 }}>
                {results.length ? `${results.length} ${results.length === 1 ? "answer" : "answers"} for "${q.trim()}"` : `Nothing matches "${q.trim()}". Try other words, like refund, OTP or sold out, or chat with support below.`}
              </p>
              <div style={{ marginTop: 6 }}>
                {results.map(({ e, topic }) => (
                  <Link key={e.href} href={e.href} transitionTypes={["nav-forward"]} style={{ display: "flex", gap: 12, alignItems: "center", padding: "14px 0", borderBottom: "1px solid #dfe3dc", textDecoration: "none", color: "inherit" }}>
                    {topic && <Icon name={topic.icon} size={22} />}
                    <span style={{ flex: 1, fontSize: 17, lineHeight: 1.35 }}>
                      <b>{e.title}</b>
                      <br />
                      <span className="muted" style={{ fontSize: 14 }}>
                        {topic?.title}
                      </span>
                    </span>
                    <Icon name="back" size={18} style={{ transform: "rotate(180deg)", color: "#5b6259" }} />
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
              {topics.map((t) => {
                const first = ARTICLES.find((a) => a.topic === t.id && a.for.includes(audience)) ?? ARTICLES.find((a) => a.topic === t.id);
                return (
                  <Link key={t.id} className="card" style={{ flex: "1 1 260px", padding: 20, textDecoration: "none", display: "grid", gap: 8 }} href={`/help/${first?.slug ?? ""}`} transitionTypes={["nav-forward"]}>
                    <Icon name={t.icon} size={26} />
                    <b style={{ fontSize: 18 }}>{t.title}</b>
                    <span className="muted" style={{ fontSize: 15 }}>
                      {t.hint}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
