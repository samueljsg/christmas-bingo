/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        pine: {
          950: '#050f14',
          900: '#091920',
          800: '#102933',
          700: '#173c47',
        },
        gold: {
          300: '#fde28a',
          400: '#f7ca4f',
          500: '#e5aa2b',
          600: '#c18418',
        },
        holly: {
          400: '#ef5b67',
          500: '#d93848',
          600: '#b32433',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      animation: {
        'spin-slow': 'spin 8s linear infinite',
        'spin-reel': 'spin 5s linear infinite',
        'pulse-soft': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
