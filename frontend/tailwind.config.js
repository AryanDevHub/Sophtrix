/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        sophtrix: {
          orange: "#FF8A3D",
          violet: "#A78BFA",
          cyan: "#38BDF8",
          emerald: "#34D399",
          amber: "#FBBF24",
          rose: "#FB7185",
        },
      },
    },
  },
  plugins: [],
};
