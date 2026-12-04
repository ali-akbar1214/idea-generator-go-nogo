import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        ink: "var(--ink)",
        "ink-muted": "var(--ink-muted)",
        line: "var(--line)",
        accent: "var(--accent)",
        go: "var(--go)",
        pivot: "var(--pivot)",
        nogo: "var(--nogo)",
        insufficient: "var(--insufficient)",
      },
      fontFamily: {
        serif: ['"Newsreader"', "Georgia", "serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
      fontSize: {
        "12": ["12px", { lineHeight: "1.5" }],
        "13": ["13px", { lineHeight: "1.5" }],
        "14": ["14px", { lineHeight: "1.5" }],
        "16": ["16px", { lineHeight: "1.5" }],
        "20": ["20px", { lineHeight: "1.25" }],
        "26": ["26px", { lineHeight: "1.15" }],
        "36": ["36px", { lineHeight: "1.15" }],
        "56": ["56px", { lineHeight: "1.15" }],
      },
      borderRadius: {
        control: "4px",
        panel: "6px",
      },
      maxWidth: {
        dossier: "1200px",
        measure: "68ch",
      },
      boxShadow: {
        overlay: "var(--shadow-overlay)",
      },
    },
  },
  plugins: [],
};

export default config;
