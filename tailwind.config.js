/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#f1f3f7',
          900: '#f7f8fb',
          850: '#ffffff',
          800: '#eef1f5',
          750: '#e5e9ef',
          700: '#d9dfe7',
          600: '#c6cfda',
          500: '#a7b2c0',
        },
        paper: '#141821',
        muted: '#5b6573',
        accent: '#cf4324',
        select: '#086f8b',
        live: '#c81d33',
        ok: '#0f7a52',
      },
      fontFamily: {
        sans: ['Barlow', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        cond: ['"Barlow Condensed"', 'Barlow', 'sans-serif'],
        display: ['"Bebas Neue"', '"Barlow Condensed"', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['10px', '14px'],
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};
