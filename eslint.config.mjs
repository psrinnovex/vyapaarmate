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
  }
];

export default config;
