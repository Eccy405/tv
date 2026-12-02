/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#09090b',
          900: '#0d0d12',
          850: '#12121a',
          800: '#171722',
          700: '#1f1f2e',
        },
        dragon: {
          500: '#a855f7',
          600: '#9333ea',
          700: '#7e22ce',
        },
      },
      boxShadow: {
        'dragon-glow': '0 0 24px -4px rgba(168, 85, 247, 0.25)',
        'dragon-ring': '0 0 0 1px rgba(168, 85, 247, 0.4), 0 0 18px -2px rgba(147, 51, 234, 0.28)',
      },
    },
  },
  plugins: [],
};
