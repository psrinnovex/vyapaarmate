import type { MetadataRoute } from "next";
import { closedPage, PRE_REGISTER } from "@/features/launch";
import { absoluteUrl, siteConfig } from "@/lib/site";
import { ARTICLES } from "@/screens/site/parts/help-articles";
import { KINDS } from "@/screens/site/parts/kinds";
import { loadPlatform } from "@/server/platform";

export const revalidate = 3600;

type Freq = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;

/** The public website (W01 to W28). Shop pages join this list once real shops are live. */
const pages: [path: string, priority: number, changeFrequency: Freq][] = [
  ["/", 1, "weekly"],
  [PRE_REGISTER, 0.9, "monthly"],
  ["/pricing", 0.9, "monthly"],
  ["/demo", 0.8, "monthly"],
  ["/sync-lab", 0.6, "monthly"],
  ["/ai", 0.7, "monthly"],
  ["/install", 0.7, "monthly"],
  ["/join", 0.8, "monthly"],
  ["/shops", 0.7, "daily"],
  ["/help", 0.7, "weekly"],
  ["/contact", 0.6, "yearly"],
  ["/about", 0.5, "yearly"],
  ["/technology", 0.5, "yearly"],
  ["/partners", 0.5, "yearly"],
  ["/complaints", 0.4, "yearly"],
  ["/delete-account", 0.4, "yearly"],
  ["/accessibility", 0.3, "yearly"],
  ["/privacy", 0.3, "yearly"],
  ["/terms", 0.3, "yearly"],
  ["/seller-agreement", 0.3, "yearly"],
  ["/refunds", 0.3, "yearly"],
  ["/cookies", 0.2, "yearly"],
  ...KINDS.map((k): [string, number, Freq] => [`/for/${k.slug}`, 0.8, "monthly"]),
  ...ARTICLES.map((a): [string, number, Freq] => [`/help/${a.slug}`, 0.5, "monthly"])
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { open } = (await loadPlatform({ fresh: true })).launch;
  const lastModified = new Date();
  const image = absoluteUrl("/opengraph-image");
  // Before launch the product's own pages are closed; once open, pre-registration is over.
  const shown = pages.filter(([path]) => (open ? path !== PRE_REGISTER : !closedPage(path)));
  return shown.map(([path, priority, changeFrequency]) => {
    const url = absoluteUrl(path);
    return {
      url,
      lastModified,
      changeFrequency,
      priority,
      alternates: { languages: { [siteConfig.language]: url, "x-default": url } },
      images: [image]
    };
  });
}
