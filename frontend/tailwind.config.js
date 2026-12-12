/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f7fee7',
          100: '#ecfccb',
          400: '#a3e635',
          500: 'rgb(var(--tx-accent) / <alpha-value>)',
          600: 'rgb(var(--tx-accent-hover) / <alpha-value>)',
          700: '#3f6212',
        },
        surface: {
          base: 'rgb(var(--tx-bg) / <alpha-value>)',
          card: 'rgb(var(--tx-surface) / <alpha-value>)',
          cardMuted: 'rgb(var(--tx-elevated) / <alpha-value>)',
          border: 'rgb(var(--tx-border) / <alpha-value>)',
          borderLight: 'rgb(var(--tx-border-light) / <alpha-value>)',
        },
        parimatch: {
          bg: 'rgb(var(--tx-bg) / <alpha-value>)',
          card: 'rgb(var(--tx-surface) / <alpha-value>)',
          cardLight: 'rgb(var(--tx-elevated) / <alpha-value>)',
          yellow: 'rgb(var(--tx-accent) / <alpha-value>)',
          yellowHover: 'rgb(var(--tx-accent-hover) / <alpha-value>)',
          red: '#e81e25',
          amber: '#f59e0b',
          blue: '#3b82f6',
          win: '#16a34a',
          border: 'rgb(var(--tx-border) / <alpha-value>)',
          textMuted: 'rgb(var(--tx-muted) / <alpha-value>)',
        },
        fotmob: {
          bg: 'rgb(var(--tx-bg) / <alpha-value>)',
          card: 'rgb(var(--tx-surface) / <alpha-value>)',
          cardLight: 'rgb(var(--tx-elevated) / <alpha-value>)',
          green: 'rgb(var(--tx-accent) / <alpha-value>)',
          greenHover: 'rgb(var(--tx-accent-hover) / <alpha-value>)',
          red: '#e81e25',
          amber: '#f59e0b',
          blue: '#3b82f6',
          border: 'rgb(var(--tx-border) / <alpha-value>)',
          textMuted: 'rgb(var(--tx-muted) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['"Archivo"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Archivo"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Roboto Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
