import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { SitePage } from "@/ui/vm";
import { ARTICLES, topicById, type Article } from "./parts/help-articles";
import { Feedback } from "./parts/small";

/** **Received** in article text is a button name, set in bold. */
function rich(text: string): ReactNode {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <Fragment key={i}>{part}</Fragment>));
}

/** W10 Help article */
export default function ScreenW10HelpArticle({ article }: { article: Article }) {
  const topic = topicById(article.topic);
  const related = [
    ...(article.related ?? []),
    ...ARTICLES.filter((a) => a.topic === article.topic && a.slug !== article.slug).map((a) => ({ label: a.title, href: `/help/${a.slug}` }))
  ].slice(0, 3);
  return (
    <SitePage>
      <section>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "40px 24px 96px" }}>
          <p className="muted" style={{ fontSize: 15 }}>
            <Link href="/help" transitionTypes={["nav-back"]}>
              Help
            </Link>
            , {topic?.title}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 56, marginTop: 14 }}>
            <article style={{ flex: "999 1 560px", maxWidth: "72ch", minWidth: 0 }}>
              <h1 className="d" style={{ fontSize: "clamp(36px, 6vw, 52px)", marginTop: 0 }}>
                {article.title}
              </h1>
              <div style={{ fontSize: 18, lineHeight: 1.65, marginTop: 20 }}>
                {article.body.map((b, i) =>
                  "p" in b ? (
                    <p key={i} style={{ marginTop: i ? 12 : 0 }}>
                      {rich(b.p)}
                    </p>
                  ) : "h" in b ? (
                    <h2 key={i} className="d" style={{ fontSize: 26, marginTop: 28 }}>
                      {b.h}
                    </h2>
                  ) : (
                    <ol key={i} style={{ paddingLeft: 22 }}>
                      {b.ol.map((li) => (
                        <li key={li}>{rich(li)}</li>
                      ))}
                    </ol>
                  )
                )}
              </div>
              <Feedback />
            </article>
            {related.length > 0 && (
              <aside style={{ flex: "1 1 260px" }} aria-label="Related">
                <p style={{ fontWeight: 700 }}>Related</p>
                <div style={{ marginTop: 6 }}>
                  {related.map((r, i) => (
                    <Link key={r.href} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderBottom: i < related.length - 1 ? "1px solid #dfe3dc" : undefined, textDecoration: "none", color: "inherit" }} href={r.href}>
                      <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>{r.label}</span>
                    </Link>
                  ))}
                </div>
              </aside>
            )}
          </div>
        </div>
      </section>
    </SitePage>
  );
}
