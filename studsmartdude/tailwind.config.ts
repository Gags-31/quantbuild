import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        bg: {
          primary: "#080812",
          secondary: "#101020",
          card: "rgba(255,255,255,0.06)",
        },
        accent: {
          purple: "#A855F7",
          blue: "#38BDF8",
          pink: "#EC4899",
          orange: "#FB923C",
          yellow: "#FACC15",
          green: "#34D399",
        },
      },
      fontFamily: {
        sans: ["var(--font-outfit)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 30px rgba(168,85,247,0.25)",
        glowBlue: "0 0 30px rgba(56,189,248,0.25)",
      },
      backgroundImage: {
        "rainbow-gradient": "linear-gradient(135deg, #A855F7 0%, #38BDF8 25%, #34D399 50%, #FACC15 75%, #EC4899 100%)",
        "hero-gradient": "linear-gradient(135deg, #A855F7 0%, #EC4899 50%, #FB923C 100%)",
      },
      animation: {
        "float": "float 8s ease-in-out infinite",
        "float-slow": "float 12s ease-in-out infinite",
        "pulse-glow": "pulseGlow 2.5s ease-in-out infinite",
        "shimmer": "shimmer 2s linear infinite",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-18px)" },
        },
        pulseGlow: {
          "0%, 100%": { boxShadow: "0 0 20px rgba(168,85,247,0.25)" },
          "50%": { boxShadow: "0 0 45px rgba(236,72,153,0.45)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
