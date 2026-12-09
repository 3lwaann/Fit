import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Semantic colors for evidence vs. gaps — kept distinct on purpose.
        strong: "#16a34a",
        partial: "#d97706",
        none: "#dc2626",
      },
    },
  },
  plugins: [],
};

export default config;
