/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f2f5fb', 100: '#e3e9f5', 200: '#c3cfe6', 300: '#93a7cc', 400: '#5f78a8',
          500: '#3c5587', 600: '#2a3f6b', 700: '#1d2e53', 800: '#14223f', 900: '#0d1730', 950: '#080f22',
        },
        gold: {
          50: '#fdf8eb', 100: '#faeecb', 200: '#f4dc93', 300: '#edc65a', 400: '#e5b134',
          500: '#d4961c', 600: '#b07514', 700: '#8c5714', 800: '#734617', 900: '#623b18',
        },
        surface: { DEFAULT: '#ffffff', muted: '#f5f6f8', sunken: '#eceef2' },
        ink: { DEFAULT: '#0d1730', soft: '#46526b', faint: '#7b8499' },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', '"Noto Sans Devanagari"', 'sans-serif'],
        display: ['"Space Grotesk"', '"Inter"', 'system-ui', '"Noto Sans Devanagari"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(13,23,48,.04), 0 4px 16px -4px rgba(13,23,48,.08)',
        lift: '0 2px 4px rgba(13,23,48,.05), 0 18px 40px -12px rgba(13,23,48,.22)',
        gold: '0 8px 24px -8px rgba(212,150,28,.55)',
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
      keyframes: {
        blurIn: { '0%': { opacity: 0, filter: 'blur(12px)', transform: 'translateY(12px)' }, '100%': { opacity: 1, filter: 'blur(0)', transform: 'none' } },
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(10px)' }, '100%': { opacity: 1, transform: 'none' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        slideIn: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'none' } },
      },
      animation: {
        blurIn: 'blurIn .9s cubic-bezier(.2,.7,.2,1) both',
        fadeUp: 'fadeUp .45s ease-out both',
        marquee: 'marquee 38s linear infinite',
        slideIn: 'slideIn .25s ease-out both',
      },
    },
  },
  plugins: [],
};
