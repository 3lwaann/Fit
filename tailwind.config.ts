import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        // One accent color for the whole app.
        brand: {
          50: "#eef2ff",
          100: "#e0e7ff",
          200: "#c7d2fe",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
          900: "#312e81",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px -6px rgba(15, 23, 42, 0.08)",
        lift: "0 10px 30px -12px rgba(15, 23, 42, 0.18)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "slide-in": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        "grow-y": { from: { transform: "scaleY(0)" }, to: { transform: "scaleY(1)" } },
        "grow-x": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
        draw: { from: { strokeDasharray: "1", strokeDashoffset: "1" }, to: { strokeDasharray: "1", strokeDashoffset: "0" } },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-4px)" } },
        wave: { "0%, 60%, 100%": { transform: "rotate(0)" }, "15%, 45%": { transform: "rotate(14deg)" }, "30%": { transform: "rotate(-8deg)" } },
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
        "slide-in": "slide-in 0.25s ease-out both",
        "grow-y": "grow-y 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "grow-x": "grow-x 0.7s cubic-bezier(0.22, 1, 0.36, 1) both",
        draw: "draw 1.2s ease-out both",
        float: "float 3s ease-in-out infinite",
        wave: "wave 1.8s ease-in-out 0.4s 2 both",
      },
    },
  },
  plugins: [],
};

export default config;
