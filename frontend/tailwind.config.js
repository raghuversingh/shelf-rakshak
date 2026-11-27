export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          50:  "#f0f7f2",
          100: "#dcece1",
          200: "#b9d9c3",
          300: "#8ebfa0",
          400: "#5e9f78",
          500: "#3d8259",
          600: "#2f6b45",
          700: "#245636",
          800: "#1b4229",
          900: "#122c1b",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
};
