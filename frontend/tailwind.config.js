/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Sora",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
      },
      colors: {
        kp: {
          bg: "var(--kp-bg)",
          workspace: "var(--kp-workspace)",
          surface: "var(--kp-surface)",
          "surface-muted": "var(--kp-surface-muted)",
          "surface-elevated": "var(--kp-surface-elevated)",
          "surface-hover": "var(--kp-surface-hover)",
          border: "var(--kp-border)",
          "border-strong": "var(--kp-border-strong)",
          "border-hover": "var(--kp-border-hover)",
          text: "var(--kp-text)",
          "text-secondary": "var(--kp-text-secondary)",
          "text-muted": "var(--kp-text-muted)",
          primary: "var(--kp-primary)",
          "primary-hover": "var(--kp-primary-hover)",
          "primary-fg": "var(--kp-primary-fg)",
          emerald: "var(--kp-emerald)",
          "emerald-strong": "var(--kp-emerald-strong)",
          "emerald-bg": "var(--kp-emerald-bg)",
          red: "var(--kp-red)",
          "red-strong": "var(--kp-red-strong)",
          "red-bg": "var(--kp-red-bg)",
          amber: "var(--kp-amber)",
          "amber-bg": "var(--kp-amber-bg)",
        },
      },
      boxShadow: {
        "kp-card": "var(--kp-shadow-card)",
        "kp-elevated": "var(--kp-shadow-elevated)",
        "kp-glass": "var(--kp-shadow-glass)",
      },
      transitionTimingFunction: {
        kp: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
