import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        // One accent color for the whole app.
        brand: {
          50: "#f1f4f9",
          100: "#e2e8f2",
          200: "#c5d0e3",
          300: "#9aaccc",
          400: "#6b80a8",
          500: "#3d5283",
          600: "#1b2a4a",
          700: "#141f38",
          800: "#0f182c",
          900: "#0a101f",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04)",
        lift: "0 12px 32px -12px rgba(15, 23, 42, 0.22)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "slide-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        "grow-y": { from: { transform: "scaleY(0)" }, to: { transform: "scaleY(1)" } },
        "grow-x": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
        draw: { from: { strokeDasharray: "1", strokeDashoffset: "1" }, to: { strokeDasharray: "1", strokeDashoffset: "0" } },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-4px)" } },
        pulse1: { "0%": { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(20,184,166,0.45)" }, "40%": { transform: "scale(1.06)" }, "100%": { transform: "scale(1)", boxShadow: "0 0 0 10px rgba(20,184,166,0)" } },
        reveal: { from: { clipPath: "inset(0 0 100% 0)", transform: "translateY(0.3em)" }, to: { clipPath: "inset(0 0 0 0)", transform: "none" } },
        "reveal-x": { from: { clipPath: "inset(0 100% 0 0)" }, to: { clipPath: "inset(0 0 0 0)" } },
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        "pop-in": { from: { opacity: "0", transform: "scale(0.96) translateY(8px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
        "slide-in": "slide-in 0.25s ease-out both",
        "grow-y": "grow-y 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "grow-x": "grow-x 0.7s cubic-bezier(0.22, 1, 0.36, 1) both",
        draw: "draw 1.2s ease-out both",
        float: "float 3s ease-in-out infinite",
        pulse1: "pulse1 0.5s ease-out",
        reveal: "reveal 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "reveal-x": "reveal-x 0.8s cubic-bezier(0.22, 1, 0.36, 1) both",
        "sheet-up": "sheet-up 0.32s cubic-bezier(0.32, 0.72, 0, 1) both",
        "pop-in": "pop-in 0.22s cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;
