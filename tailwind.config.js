/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        navy: {
          50: '#f0f4fa',
          100: '#dce5f2',
          200: '#bccce6',
          300: '#8eaad4',
          400: '#5b81bd',
          500: '#3a60a3',
          600: '#294885',
          700: '#1f376a',
          800: '#162851',
          900: '#0f1c3b',
          950: '#091229',
        },
      },
      boxShadow: {
        'card': '0 1px 3px 0 rgba(15, 28, 59, 0.04), 0 1px 2px -1px rgba(15, 28, 59, 0.04)',
        'card-hover': '0 10px 25px -5px rgba(15, 28, 59, 0.07), 0 4px 10px -6px rgba(15, 28, 59, 0.04)',
      },
    },
  },
  plugins: [],
}

