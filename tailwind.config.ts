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
    // Corners: 8 for small things, 24 for cards and sheets, full for pills and buttons.
    borderRadius: {
      none: "0",
      sm: "8px",
      DEFAULT: "8px",
      md: "8px",
      lg: "8px",
      xl: "24px",
      "2xl": "24px",
      "3xl": "24px",
      full: "9999px",
      inherit: "inherit",
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      // 60/30/10 palette, "Blush Pink Luxury".
      // 60: White pages and cards, with pink hairlines and a faint blush for quiet surfaces.
      // 30: Raspberry (#9D174D), for navigation, links and the main buttons. Deep plum for text.
      // 10: Deep teal (#0F766E), the one call to action on a screen. It is the pink's opposite,
      //     so the main action is never lost against the page.
      colors: {
        alu: {
          50: "#ffffff",
          100: "#fff8fb",
          200: "#ffffff",
          300: "#fbd9e8",
          400: "#f5bfd6",
        },
        brand: {
          50: "#fff1f6",
          100: "#fbe3ee",
          200: "#fbcfe8",
          300: "#f7a3c8",
          400: "#f472b6",
          500: "#db2777",
          600: "#9d174d",
          700: "#831843",
          800: "#6b1238",
          900: "#500724",
        },
        accent: {
          50: "#f0fdfa",
          100: "#ccfbf1",
          200: "#99f6e4",
          300: "#5eead4",
          400: "#14b8a6",
          500: "#0f766e",
          600: "#115e59",
          700: "#134e4a",
        },
        // Plum-tinted grays: pink hairlines, deep plum text.
        slate: {
          50: "#fcf3f7",
          100: "#f8eaf0",
          200: "#f1dde6",
          300: "#d9c3cf",
          400: "#a68d9c",
          500: "#765a6a",
          600: "#5e4254",
          700: "#4a2d41",
          800: "#3a2032",
          900: "#2b1220",
        },
        stone: { 50: "#fff1f6" },
      },
      // One shadow style for cards, modals and popovers.
      boxShadow: {
        card: "0 1px 2px rgba(157, 23, 77, 0.06)",
        sm: "0 1px 2px rgba(157, 23, 77, 0.06)",
        DEFAULT: "0 1px 2px rgba(157, 23, 77, 0.06)",
        lift: "0 12px 32px -12px rgba(80, 7, 36, 0.22)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        "grow-y": { from: { transform: "scaleY(0)" }, to: { transform: "scaleY(1)" } },
        "grow-x": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
        changed: { "0%, 40%": { opacity: "1" }, "100%": { opacity: "0" } },
        draw: { from: { strokeDasharray: "1", strokeDashoffset: "1" }, to: { strokeDasharray: "1", strokeDashoffset: "0" } },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-4px)" } },
        pulse1: { "0%": { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(15,118,110,0.35)" }, "40%": { transform: "scale(1.06)" }, "100%": { transform: "scale(1)", boxShadow: "0 0 0 10px rgba(15,118,110,0)" } },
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
        changed: "changed 2.4s ease-out both",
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
