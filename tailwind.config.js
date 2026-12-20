/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Monochrome "noir" scale (kept under the name navy so every component follows the new theme)
        navy: {
          50: '#f5f5f4', 100: '#e8e8e6', 200: '#d2d2cf', 300: '#a9a9a5', 400: '#7d7d79',
          500: '#5b5b58', 600: '#40403e', 700: '#2b2b2a', 800: '#1b1b1b', 900: '#0f0f0f', 950: '#080808',
        },
        // Champagne accent (kept under the name gold)
        gold: {
          50: '#f8f7f3', 100: '#efece4', 200: '#e2ddd0', 300: '#d2cab6', 400: '#c2b79c', 500: '#a8997a',
          600: '#7a6e52', 700: '#655b43', 800: '#4c4433', 900: '#363026',
        },
        surface: { DEFAULT: '#ffffff', muted: '#f4f3f0', sunken: '#eae9e5' },
        ink: { DEFAULT: '#0f0f0f', soft: '#4a4a47', faint: '#85857f' },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', '"Noto Sans Devanagari"', 'sans-serif'],
        display: ['"Archivo"', '"Inter"', 'system-ui', '"Noto Sans Devanagari"', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', '"Noto Serif Devanagari"', 'serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(0,0,0,.02)',
        lift: '0 18px 40px -18px rgba(0,0,0,.28)',
        gold: 'none',
      },
      borderRadius: { lg: '3px', xl: '4px', '2xl': '4px', '3xl': '6px' },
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
