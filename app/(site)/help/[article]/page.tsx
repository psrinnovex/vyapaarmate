import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W10-help-article";
import { ARTICLES, articleBySlug } from "@/screens/site/parts/help-articles";
import { crumbs, JsonLd } from "@/screens/site/parts/structured";

export const dynamicParams = false;

export function generateStaticParams() {
  return ARTICLES.map((a) => ({ article: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ article: string }> }): Promise<Metadata> {
  const article = articleBySlug((await params).article);
  if (!article) return {};
  const first = article.body.find((b) => "p" in b);
  const description = first && "p" in first ? first.p.replace(/\*\*/g, "").slice(0, 155) : article.title;
  return createMetadata({ title: article.title, description, path: `/help/${article.slug}` });
}

/** W10: a help article. */
export default async function Page({ params }: { params: Promise<{ article: string }> }) {
  const article = articleBySlug((await params).article);
  if (!article) notFound();
  return (
    <>
      <JsonLd nodes={[crumbs([{ name: "Help", path: "/help" }, { name: article.title, path: `/help/${article.slug}` }])]} />
      <Screen article={article} />
    </>
  );
}
