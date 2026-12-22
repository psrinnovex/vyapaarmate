import { WhenOpen } from "@/features/launch-live";
import Link from "@/ui/link";
import { SitePage } from "@/ui/vm";
import { KINDS, kindBySlug, type Kind } from "./parts/kinds";

/** W03 For your kind of shop: one page per kind, the chips move between them. */
export default function ScreenW03ShopKind({ kind }: { kind: Kind }) {
  const columns = [kind, ...kind.compare.map((slug) => kindBySlug(slug)!)];
  const rows: [string, keyof Kind["table"]][] = [
    ["Customers choose", "choose"],
    ["Counter sees", "counter"],
    ["Payment", "payment"],
    ["Messages", "messages"]
  ];
  return (
    <SitePage>
      <section>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "48px 24px 56px" }}>
          <nav aria-label="Kinds of shop" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {KINDS.map((k) => (
              <Link key={k.slug} href={`/for/${k.slug}`} className={`chip s-chip${k.slug === kind.slug ? " ink" : ""}`} aria-current={k.slug === kind.slug ? "page" : undefined} scroll={false}>
                {k.chip}
              </Link>
            ))}
          </nav>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 48, alignItems: "center", marginTop: 28 }}>
            <div style={{ flex: "999 1 520px", minWidth: 0 }}>
              <h1 className="d" style={{ fontSize: "clamp(42px, 8vw, 76px)", fontWeight: 790, lineHeight: 0.95 }}>
                {kind.h1}
              </h1>
              <p style={{ fontSize: 20, marginTop: 18, maxWidth: "60ch" }}>{kind.intro}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 26 }}>
                <WhenOpen
                  before={
                    <Link className="btn signal lg" href="/pre-register?for=shop">
                      Pre-register your shop
                    </Link>
                  }
                >
                  <Link className="btn signal lg" href={kind.sample.href}>
                    {kind.sample.label}
                  </Link>
                  <Link className="btn out lg" href="/join">
                    Register your shop
                  </Link>
                </WhenOpen>
              </div>
            </div>
            <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div className="board">
                <span className="loc" style={{ fontSize: 30 }}>
                  {kind.board.loc}
                </span>
                <span className="en" style={{ fontSize: 29 }}>
                  {kind.board.en}
                </span>
              </div>
              <img
                src={`/clay/${kind.clay}.png`}
                alt=""
                width={140}
                height={140}
                style={{ display: "block", flexShrink: 0, width: 140, height: 140, margin: "-22px 0 0 min(220px, 40vw)", transform: "rotate(-10deg)", filter: "drop-shadow(0 18px 20px rgba(0,0,0,.18))" }}
              />
            </div>
          </div>
        </div>
      </section>
      <section>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "24px 24px 64px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 32 }}>
            {kind.features.map(([title, text]) => (
              <div key={title} style={{ flex: "1 1 260px", borderTop: "2px solid #000", paddingTop: 14 }}>
                <p className="d" style={{ fontSize: 24 }}>
                  {title}
                </p>
                <p style={{ fontSize: 16, marginTop: 8 }}>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section style={{ background: "#f2f4f0" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "40px 24px 80px" }}>
          <h2 className="d" style={{ fontSize: "clamp(32px, 5vw, 44px)" }}>
            What changes for {kind.article}
          </h2>
          <div className="s-scroller" style={{ marginTop: 20 }} tabIndex={0} role="region" aria-label={`What changes for ${kind.article}, compared with other shops`}>
            <table className="tbl" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th>
                    <span className="sr-only">For</span>
                  </th>
                  {columns.map((c) => (
                    <th key={c.slug}>{c.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, key]) => (
                  <tr key={key}>
                    <td>{label}</td>
                    {columns.map((c) => (
                      <td key={c.slug}>{c.table[key]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </SitePage>
  );
}
