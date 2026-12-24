import type { MetadataRoute } from "next";
import { iconPath } from "@/features/festivals";
import { siteConfig } from "@/lib/site";
import { loadPlatform } from "@/server/platform";

/** Read each time: it names the icon the team chose (features/festivals.ts). */
export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // The everyday icon, not a festival's: a browser looks here only now and then, so a festival would stay on home screens.
  const icon = (await loadPlatform()).icons.customer;
  return {
    name: siteConfig.title,
    short_name: siteConfig.name,
    description: siteConfig.shortDescription,
    start_url: "/?source=installed-app",
    id: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    lang: siteConfig.language,
    dir: "ltr",
    launch_handler: {
      client_mode: "navigate-existing"
    },
    prefer_related_applications: false,
    background_color: "#faf7f0",
    theme_color: siteConfig.themeColor,
    categories: ["business", "productivity", "shopping"],
    icons: [
      {
        src: iconPath("customer", icon, 192),
        sizes: "192x192",
        type: "image/png",
        purpose: "any"
      },
      {
        src: iconPath("customer", icon, 512),
        sizes: "512x512",
        type: "image/png",
        purpose: "any"
      },
      {
        src: iconPath("customer", icon, "mask"),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      },
      ...(icon ? [] : [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" as const }])
    ]
  };
}
