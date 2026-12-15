import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    // Design tokens. Every value is either the same or clearly different: no near-duplicates.
    // Type: caption 12, body 14, heading 22, title 32, figure 44.
    fontSize: {
      xs: ["12px", { lineHeight: "16px" }],
      sm: ["14px", { lineHeight: "20px" }],
      base: ["14px", { lineHeight: "20px" }],
      lg: ["22px", { lineHeight: "28px" }],
      xl: ["22px", { lineHeight: "28px" }],
      "2xl": ["22px", { lineHeight: "28px" }],
      "3xl": ["32px", { lineHeight: "38px" }],
      "4xl": ["44px", { lineHeight: "48px" }],
      "5xl": ["44px", { lineHeight: "48px" }],
    },
    // Weights: regular and semibold for reading text; bold only with the display font.
    fontWeight: { normal: "400", medium: "600", semibold: "600", bold: "700" },
    // Corners: 8 for small things, 20 for cards and sheets, full for pills.
    borderRadius: {
      none: "0",
      sm: "8px",
      DEFAULT: "8px",
      md: "8px",
      lg: "8px",
      xl: "20px",
      "2xl": "20px",
      "3xl": "20px",
      full: "9999px",
      inherit: "inherit",
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      // 60/30/10 palette.
      // 60: Starlight Aluminium, the warm light gray of pages and surfaces.
      // 30: Slate Indigo, for text, navigation and dark panels.
      // 10: Tangelo Flash (#FF6B1A), only for the main action and small highlights.
      colors: {
        alu: {
          50: "#faf9f7",
          100: "#f2f0ec",
          200: "#e9e6e0",
          300: "#dcd8d0",
          400: "#c4bfb5",
        },
        brand: {
          50: "#f0f1f6",
          100: "#e1e3ed",
          200: "#c3c6d9",
          300: "#9a9fbb",
          400: "#6c7296",
          500: "#474d72",
          600: "#2e3250",
          700: "#252942",
          800: "#1c1f33",
          900: "#141625",
        },
        accent: {
          50: "#fff4ed",
          100: "#ffe4d3",
          200: "#ffc6a3",
          300: "#ffa06b",
          400: "#ff8540",
          500: "#ff6b1a",
          600: "#e8590b",
          700: "#c0460a",
        },
        // Grays tuned to sit between aluminium and indigo: warm hairlines, indigo text.
        slate: {
          50: "#f6f5f2",
          100: "#eceae5",
          200: "#dfdcd5",
          300: "#b8b5b0",
          400: "#8e8f9c",
          500: "#666a80",
          600: "#4c5068",
          700: "#3a3d55",
          800: "#2c2f45",
          900: "#22253a",
        },
        stone: { 50: "#f2f0ec" },
      },
      // One shadow style for cards, modals and popovers.
      boxShadow: {
        card: "0 1px 2px rgba(34, 37, 58, 0.05)",
        sm: "0 1px 2px rgba(34, 37, 58, 0.05)",
        DEFAULT: "0 1px 2px rgba(34, 37, 58, 0.05)",
        lift: "0 12px 32px -12px rgba(34, 37, 58, 0.25)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        "grow-y": { from: { transform: "scaleY(0)" }, to: { transform: "scaleY(1)" } },
        "grow-x": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
        draw: { from: { strokeDasharray: "1", strokeDashoffset: "1" }, to: { strokeDasharray: "1", strokeDashoffset: "0" } },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-4px)" } },
        pulse1: { "0%": { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(255,107,26,0.35)" }, "40%": { transform: "scale(1.06)" }, "100%": { transform: "scale(1)", boxShadow: "0 0 0 10px rgba(255,107,26,0)" } },
        reveal: { from: { clipPath: "inset(-20% -5% 100% -5%)", transform: "translateY(0.3em)" }, to: { clipPath: "inset(-20% -5% -30% -5%)", transform: "none" } },
        "reveal-x": { from: { clipPath: "inset(0 100% 0 0)" }, to: { clipPath: "inset(0 0 0 0)" } },
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        "pop-in": { from: { opacity: "0", transform: "scale(0.96) translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        shake: { "0%,100%": { transform: "translateX(0)" }, "20%": { transform: "translateX(-6px)" }, "40%": { transform: "translateX(5px)" }, "60%": { transform: "translateX(-3px)" }, "80%": { transform: "translateX(2px)" } },
        "check-pop": { "0%": { transform: "scale(0.4)", opacity: "0" }, "60%": { transform: "scale(1.2)", opacity: "1" }, "100%": { transform: "scale(1)" } },
      },
      // Slow in and slow out: one shared easing, short durations (snappy timing).
      transitionTimingFunction: { DEFAULT: "cubic-bezier(0.22, 1, 0.36, 1)", spring: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
      transitionDuration: { DEFAULT: "180ms" },
      animation: {
        "fade-up": "fade-up 0.25s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.2s ease-out both",
        "slide-in": "slide-in 0.28s cubic-bezier(0.32, 0.72, 0, 1) both",
        "grow-y": "grow-y 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "grow-x": "grow-x 0.7s cubic-bezier(0.22, 1, 0.36, 1) both",
        draw: "draw 1.2s ease-out both",
        float: "float 3s ease-in-out infinite",
        pulse1: "pulse1 0.5s ease-out",
        reveal: "reveal 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        "reveal-x": "reveal-x 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "sheet-up": "sheet-up 0.32s cubic-bezier(0.32, 0.72, 0, 1) both",
        "pop-in": "pop-in 0.26s cubic-bezier(0.34, 1.4, 0.64, 1) both",
        shake: "shake 0.36s ease-in-out",
        "check-pop": "check-pop 0.32s cubic-bezier(0.34, 1.56, 0.64, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;
