import type { Config } from "tailwindcss";

/**
 * VyapaarMate design system v2, "Live Counter" (see docs/design-system-v2.md).
 * Logo black, white and green; Anek for headlines, numbers and signboards, Instrument Sans for text.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./ui/**/*.{ts,tsx}", "./features/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}", "./screens/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#000000",
        paper: "#ffffff",
        signal: { DEFAULT: "#1ec926", deep: "#18a81f" },
        leaf: "#06702a",
        counter: "#f2f4f0",
        rule: "#dfe3dc",
        smoke: "#5b6259",
        night: { DEFAULT: "#000000", raised: "#111611", rule: "#262d25", muted: "#a6ada3" },
        pending: { DEFAULT: "#8a5a00", wash: "#fff1d6" },
        alert: { DEFAULT: "#c21f1f", wash: "#fde7e7" },
        info: { DEFAULT: "#0b5cad", wash: "#e5f0fb" },
        done: { DEFAULT: "#06702a", wash: "#e7f8e5" }
      },
      fontFamily: {
        display: ["var(--font-anek)", "Arial", "sans-serif"],
        sans: ["var(--font-instrument)", "Arial", "sans-serif"],
        sign: ["var(--font-anek)", "var(--font-anek-telugu)", "var(--font-anek-kannada)", "var(--font-anek-devanagari)", "sans-serif"]
      },
      fontSize: {
        "2xs": ["0.8125rem", { lineHeight: "1.25rem" }],
        body: ["1.0625rem", { lineHeight: "1.65rem" }]
      },
      borderRadius: {
        control: "6px",
        card: "14px",
        stage: "28px"
      },
      boxShadow: {
        float: "0 1px 0 rgb(0 0 0 / 0.05), 0 18px 40px -22px rgb(0 0 0 / 0.35)",
        lift: "0 1px 0 rgb(0 0 0 / 0.04), 0 8px 18px -12px rgb(0 0 0 / 0.28)",
        press: "inset 0 -2px 0 rgb(0 0 0 / 0.18)"
      },
      transitionTimingFunction: {
        out: "cubic-bezier(.2,.8,.2,1)"
      },
      keyframes: {
        "sound-ring": {
          "0%": { transform: "scale(1)", opacity: "0.55" },
          "100%": { transform: "scale(2.6)", opacity: "0" }
        },
        "flash-wash": {
          "0%": { backgroundColor: "rgb(30 201 38 / 0.22)" },
          "100%": { backgroundColor: "transparent" }
        },
        spin: { to: { transform: "rotate(360deg)" } }
      },
      animation: {
        "sound-ring": "sound-ring 1.8s cubic-bezier(.2,.8,.2,1) infinite",
        "flash-wash": "flash-wash 900ms ease-out 1",
        "spin-slow": "spin 1.4s linear infinite"
      }
    }
  },
  plugins: []
};

export default config;
