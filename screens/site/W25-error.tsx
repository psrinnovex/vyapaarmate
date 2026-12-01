"use client";

import Link from "next/link";
import { SitePage } from "@/ui/vm";

/** W25 Something went wrong. "Try again" re-renders the page that failed. */
export default function ScreenW25Error({ retry, reference }: { retry?: () => void; reference?: string }) {
  return (
    <SitePage>
      <section>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "96px 24px 120px" }}>
          <h1 className="d" style={{ fontSize: "clamp(36px, 6vw, 52px)", marginTop: 0 }}>
            Something went wrong on our side
          </h1>
          <p style={{ fontSize: 19, marginTop: 12 }}>Your order and payment are safe. Nothing was charged twice.</p>
          <ul style={{ fontSize: 17, lineHeight: 1.8, paddingLeft: 20, marginTop: 14 }}>
            <li>Try again in a minute</li>
            <li>Check the order in My orders before paying again</li>
          </ul>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 20 }}>
            {retry ? (
              <button type="button" className="btn ink lg" onClick={retry}>
                Try again
              </button>
            ) : (
              <Link className="btn ink lg" href="/">
                Try again
              </Link>
            )}
            <Link className="btn out lg" href="/help">
              Contact support
            </Link>
          </div>
          <p className="muted" style={{ fontSize: 14, marginTop: 18 }}>
            Error reference: {reference ?? "7f3a-91c2"}. Share it with support so we can find what happened.
          </p>
        </div>
      </section>
    </SitePage>
  );
}
