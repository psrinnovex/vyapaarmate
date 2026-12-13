import type { MetadataRoute } from "next";
import { absoluteUrl, getSiteOrigin } from "@/lib/site";
import { demoSite } from "@/lib/demo-site";

export default function robots(): MetadataRoute.Robots {
  // The demo site repeats the real pages with sample data, so search engines leave all of it out.
  if (demoSite) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/admin/",
        "/support",
        "/support/",
        "/dashboard",
        "/dashboard/",
        "/user",
        "/user/",
        "/businesses",
        "/api/",
        "/order/",
        "/login",
        "/forgot-password",
        "/reset-password",
        // Private screens of the current app: accounts, carts, payments and the shop's counter
        "/console",
        "/me$",
        "/me/",
        "/cart",
        "/checkout",
        "/booking",
        "/pay",
        "/invoice",
        "/o/",
        "/signin",
        "/signup",
        "/join/",
        "/offline",
        "/maintenance"
      ]
    },
    sitemap: absoluteUrl("/sitemap.xml"),
    host: getSiteOrigin()
  };
}
