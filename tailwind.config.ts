import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'deep-emerald': '#064E3B',
        'neon-highlight': '#6CF8BB',
        'surface': '#F7F9FB',
        'surface-container': '#EEF2F0',
        'surface-container-low': '#F3F6F4',
        'on-surface': '#191C1A',
        'on-surface-variant': '#3F4946',
        'outline': '#6F7975',
        'outline-variant': '#BEC9C4',
        'error': '#BA1A1A',
        'error-container': '#FFDAD6',
        'secondary': '#4CAF82',
      },
      fontFamily: {
        geist: ['Geist', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
