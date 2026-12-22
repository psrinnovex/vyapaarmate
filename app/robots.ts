import type { MetadataRoute } from "next";
import { absoluteUrl, getSiteOrigin } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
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
        "/invited",
        "/maintenance",
        // The demo's copies of the console and shop pages (its own page, /demo, stays listed)
        "/demo/"
      ]
    },
    sitemap: absoluteUrl("/sitemap.xml"),
    host: getSiteOrigin()
  };
}
