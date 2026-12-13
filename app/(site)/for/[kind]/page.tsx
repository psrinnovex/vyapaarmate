import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W03-shop-kind";
import { KINDS, kindBySlug } from "@/screens/site/parts/kinds";
import { crumbs, JsonLd } from "@/screens/site/parts/structured";

export const dynamicParams = false;

export function generateStaticParams() {
  return KINDS.map((k) => ({ kind: k.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const kind = kindBySlug((await params).kind);
  if (!kind) return {};
  return createMetadata({ title: `VyapaarMate for ${kind.chip.toLowerCase()}`, description: kind.description, path: `/for/${kind.slug}` });
}

/** W03: one page per kind of shop. */
export default async function Page({ params }: { params: Promise<{ kind: string }> }) {
  const kind = kindBySlug((await params).kind);
  if (!kind) notFound();
  return (
    <>
      <JsonLd nodes={[crumbs([{ name: "VyapaarMate", path: "/" }, { name: `For ${kind.chip.toLowerCase()}`, path: `/for/${kind.slug}` }])]} />
      <Screen kind={kind} />
    </>
  );
}
