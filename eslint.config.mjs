import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  {
    ignores: [
      ".next/**",
      ".claude/**",
      ".vercel/**",
      "node_modules/**",
      "apps/mobile/**",
      "legacy/**",
      ".npm-cache/**",
      "coverage/**",
      // MapLibre's own worker, copied as is (see ui/map/worker.test.ts).
      "public/vendor/**",
      "dist/**",
      "package-lock.json",
      "*.tsbuildinfo"
    ]
  },
  ...nextVitals,
  ...nextTypescript,
  {
    // Screens are drawn from the approved designs, which use plain <img> for logos and 3D icons.
    files: ["screens/**/*.tsx", "ui/vm/**/*.tsx", "features/shell/**/*.tsx"],
    rules: { "@next/next/no-img-element": "off" }
  },
  {
    // Links and page changes go through @/ui/link, which keeps the demo (/demo) and the real site apart
    files: ["app/**/*.{ts,tsx}", "screens/**/*.{ts,tsx}", "features/**/*.{ts,tsx}", "ui/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    ignores: ["app/api/**", "ui/link.tsx", "features/shell/demo-boundary.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "next/link", message: "Use Link from @/ui/link: it keeps demo pages and real pages apart" },
            { name: "next/navigation", importNames: ["useRouter", "usePathname"], message: "Use useRouter and usePathname from @/ui/link: they keep demo pages and real pages apart" }
          ]
        }
      ]
    }
  }
];

export default config;
