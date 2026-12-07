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
          50: '#fefce8',
          100: '#fef9c3',
          400: '#fde047',
          500: '#FEE100', // Parimatch Signature Electric Yellow
          600: '#e5c900',
          700: '#ca8a04',
        },
        surface: {
          base: '#0B0B0D',        // Parimatch deep obsidian canvas
          card: '#141417',        // Parimatch dark charcoal card
          cardMuted: '#1D1D22',   // Parimatch elevated / nested surface
          border: '#2A2A32',      // Parimatch crisp dark separator
          borderLight: '#3A3A45', // Parimatch hover highlight border
        },
        parimatch: {
          bg: '#0B0B0D',
          card: '#141417',
          cardLight: '#1D1D22',
          yellow: '#FEE100',
          yellowHover: '#e5c900',
          red: '#ff4b4b',
          amber: '#f59e0b',
          blue: '#3b82f6',
          win: '#22c55e',
          border: '#2A2A32',
          textMuted: '#9ca3af',
        },
        // Semantic alias kept for existing utility classes; mapped to Parimatch palette
        fotmob: {
          bg: '#0B0B0D',
          card: '#141417',
          cardLight: '#1D1D22',
          green: '#FEE100',
          greenHover: '#e5c900',
          red: '#ff4b4b',
          amber: '#f59e0b',
          blue: '#3b82f6',
          border: '#2A2A32',
          textMuted: '#9ca3af',
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Roboto Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      }
    },
  },
  plugins: [],
}
