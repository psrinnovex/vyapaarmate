const isProduction = process.env.NODE_ENV === "production";
// Uploaded photos are served from storage (NEXT_PUBLIC_MEDIA_BASE) and uploaded straight to it (VM_S3_ENDPOINT).
const originOf = (value) => {
  try {
    return value ? new URL(value).origin : "";
  } catch {
    return "";
  }
};
const mediaOrigins = [...new Set([originOf(process.env.NEXT_PUBLIC_MEDIA_BASE), originOf(process.env.VM_S3_ENDPOINT)].filter(Boolean))].join(" ");
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self' https://api.cashfree.com https://sandbox.cashfree.com",
  `script-src 'self' ${isProduction ? "" : "'unsafe-eval'"} 'unsafe-inline' https://sdk.cashfree.com https://maps.googleapis.com https://maps.gstatic.com https://www.googletagmanager.com https://www.google-analytics.com https://va.vercel-scripts.com https://translate.google.com https://translate.googleapis.com https://translate-pa.googleapis.com`,
  "style-src 'self' 'unsafe-inline' https://translate.googleapis.com https://www.gstatic.com",
  "font-src 'self' data:",
  `img-src 'self' data: blob: ${mediaOrigins} https://images.unsplash.com https://plus.unsplash.com https://*.cashfree.com https://maps.googleapis.com https://maps.gstatic.com https://*.googleapis.com https://*.gstatic.com https://www.googletagmanager.com https://www.google-analytics.com https://translate.google.com https://translate.googleapis.com https://www.google.com`,
  "media-src 'self'",
  `connect-src 'self' ${mediaOrigins} https://*.cashfree.com https://maps.googleapis.com https://*.googleapis.com https://www.googletagmanager.com https://www.google-analytics.com https://analytics.google.com https://region1.google-analytics.com https://vitals.vercel-insights.com https://translate.google.com https://translate.googleapis.com https://translate-pa.googleapis.com`,
  "frame-src https://*.cashfree.com https://www.googletagmanager.com",
  "frame-ancestors 'none'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  isProduction ? "upgrade-insecure-requests" : ""
]
  .filter(Boolean)
  .join("; ");

// The demo is its own site (lib/demo-site.ts): the real site sends "Try demo" there, and search
// engines leave the demo's copy of the pages out.
const demoSite = process.env.NEXT_PUBLIC_VM_SITE === "demo";
const demoUrl = process.env.NEXT_PUBLIC_SYNC_MODE === "remote" ? originOf(process.env.NEXT_PUBLIC_DEMO_URL) : "";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  ...(demoSite ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : [])
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    localPatterns: [
      {
        pathname: "/api/business-images/**"
      },
      {
        pathname: "/api/menu-images/**"
      }
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com"
      },
      {
        protocol: "https",
        hostname: "plus.unsplash.com"
      },
    ]
  },
  async redirects() {
    return [
      // Addresses from the earlier app, kept working after the rebuild.
      { source: "/login", destination: "/console/sign-in", permanent: false },
      { source: "/register", destination: "/join", permanent: false },
      { source: "/dashboard/:path*", destination: "/console", permanent: false },
      { source: "/user/:path*", destination: "/me", permanent: false },
      { source: "/support/:path*", destination: "/admin/support", permanent: false },
      { source: "/businesses", destination: "/shops", permanent: false },
      { source: "/b/:slug", destination: "/s/:slug", permanent: false },
      { source: "/forgot-password", destination: "/reset-password", permanent: false },
      { source: "/account-deletion", destination: "/delete-account", permanent: false },
      { source: "/technology-innovation", destination: "/technology", permanent: false },
      { source: "/features", destination: "/", permanent: false },
      {
        source: "/:path*",
        has: [{ type: "host", value: "vypaarmate.com" }],
        destination: "https://www.vyapaarmate.com/:path*",
        permanent: true
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.vypaarmate.com" }],
        destination: "https://www.vyapaarmate.com/:path*",
        permanent: true
      },
      ...(demoUrl ? [{ source: "/demo", destination: `${demoUrl}/demo`, permanent: false }] : [])
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" }
        ]
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }]
      },
      {
        source: "/(.*)",
        headers: securityHeaders
      },
      {
        // Uploaded photos are public and may show in the phone apps' web preview and in emails.
        source: "/api/v2/media/file/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }]
      }
    ];
  }
};

export default nextConfig;
