"use client";

import { useState } from "react";
import { toast } from "@/ui/vm";
import { WhenOpen } from "@/features/launch-live";
import { usePlatform } from "@/features/platform-live";
import { LangMenu } from "@/features/i18n/picker";

/** The language on legal pages: the site's own choice, so the page reads in it (the English applies; LegalPage says so). */
export function LangChips() {
  return (
    <div style={{ marginTop: 18 }}>
      <LangMenu align="start" />
    </div>
  );
}

/** Where to get an app: the link the team set (Settings, Phone apps), or a word on what to use until there is one. */
export function StoreButton({ app }: { app: "customer" | "business" }) {
  const { link } = usePlatform().apps[app];
  if (link) {
    return (
      <a className="btn ink lg" href={link}>
        {link.startsWith("https://play.google.com/") ? "Get it on Google Play" : "Download for Android"}
      </a>
    );
  }
  return (
    <button
      type="button"
      className="btn ink lg"
      onClick={() =>
        toast(app === "customer" ? "The app is not on Google Play yet. Order from any shop's link in your browser meanwhile." : "VyapaarMate Business is not on Google Play yet. Use the business console in your browser meanwhile.", {
          tone: "info",
          ms: 5000
        })
      }
    >
      Get it on Google Play
    </button>
  );
}

/** W10 "Did this help?" */
export function Feedback() {
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  return (
    <div className="panel" style={{ padding: 18, marginTop: 28, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }} aria-live="polite">
      {answer === null ? (
        <>
          <b style={{ flex: 1 }}>Did this help?</b>
          <button className="btn out sm" type="button" onClick={() => setAnswer("yes")}>
            Yes
          </button>
          <button className="btn out sm" type="button" onClick={() => setAnswer("no")}>
            No
          </button>
        </>
      ) : answer === "yes" ? (
        <b className="s-success">Thanks for telling us</b>
      ) : (
        <span className="s-success" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", flex: 1 }}>
          <b style={{ flex: "1 1 220px" }}>Sorry about that. A person can help.</b>
          <WhenOpen
            before={
              <a className="btn signal sm" href="/contact">
                Write to us
              </a>
            }
          >
            <a className="btn signal sm" href="/me/help">
              Chat with support
            </a>
          </WhenOpen>
          <a className="btn out sm" href="/complaints">
            Raise a ticket
          </a>
        </span>
      )}
    </div>
  );
}
