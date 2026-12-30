/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  safelist: ['btn-danger', 'btn-ghost', 'btn-ghost-dark', 'btn-outline-dark'], // built from the variant name in <Button>, so the scan does not see them
  theme: {
    // Shared type scale: nothing on screen is smaller than 13px (see docs/DESIGN_SYSTEM.md)
    fontSize: {
      xs: ['13px', '1.45'], sm: ['14px', '1.5'], base: ['16px', '1.55'], lg: ['18px', '1.45'], xl: ['20px', '1.35'],
      '2xl': ['24px', '1.25'], '3xl': ['30px', '1.15'], '4xl': ['38px', '1.1'], '5xl': ['46px', '1.08'], '6xl': ['56px', '1.05'], '7xl': ['72px', '1'],
    },
    // One corner size for buttons, fields and cards
    borderRadius: { none: '0', sm: '3px', DEFAULT: '4px', md: '6px', lg: '6px', xl: '6px', '2xl': '6px', '3xl': '6px', full: '9999px' },
    extend: {
      screens: { hd: '1360px' },
      colors: {
        // Brand palette (client spec). "navy" = Deep Emerald scale, "gold" = Champagne/Warm Gold scale.
        navy: {
          50: '#eef6f2', 100: '#d5e9df', 200: '#aed3c1', 300: '#7db79c', 400: '#4c9677',
          500: '#2a7d5e', 600: '#176B50', 700: '#0f5442', 800: '#0b4639', 900: '#073B32', 950: '#04261f',
        },
        gold: {
          50: '#fbf8f0', 100: '#f5eedb', 200: '#ebdfbe', 300: '#D6C49A', 400: '#cdb274',
          500: '#C5A052', 600: '#8a6b2b', 700: '#7a5f26', 800: '#654f22', 900: '#47381a',
        },
        brand: { DEFAULT: '#073B32', forest: '#176B50', gold: '#C5A052', champagne: '#D6C49A', ivory: '#FBF9F4', cream: '#F3EDE0' },
        // status families in tones that sit with the emerald and champagne brand
        slate: { 50: '#f7f5f0', 100: '#efebe2', 200: '#e2daca', 300: '#c9c1b1', 400: '#9b978c', 500: '#77766e', 600: '#5a5f5a', 700: '#434a46', 800: '#2f3632', 900: '#1C2320' },
        blue: { 50: '#eaf1f0', 100: '#d3e3e0', 200: '#b1cdc8', 300: '#8bb3ac', 400: '#5d9088', 500: '#3d766e', 600: '#2a625a', 700: '#1f5049', 800: '#173f39', 900: '#10302b' },
        violet: { 50: '#f3eee8', 100: '#e8ddd1', 200: '#d6c4b1', 300: '#bea489', 400: '#9f7f60', 500: '#846446', 600: '#6e5138', 700: '#5a412d', 800: '#463223', 900: '#33251a' },
        teal: { 50: '#e8f2ee', 100: '#cfe5dc', 200: '#a8cfbf', 300: '#79b39d', 400: '#4c9379', 500: '#2a7d5e', 600: '#1c674c', 700: '#15543e', 800: '#104231', 900: '#0b3125' },
        amber: { 50: '#faf3e2', 100: '#f4e7c8', 200: '#e8d29d', 300: '#d9b96d', 400: '#c79b45', 500: '#ab7f2c', 600: '#8f6620', 700: '#79541a', 800: '#634417', 900: '#4b3413' },
        emerald: { 50: '#e8f4ed', 100: '#cfe8da', 200: '#a5d3ba', 300: '#74b796', 400: '#459a74', 500: '#24805a', 600: '#176d4b', 700: '#12593d', 800: '#0e4631', 900: '#0b3525' },
        surface: { DEFAULT: '#ffffff', muted: '#FBF9F4', sunken: '#F3EDE0', cream: '#F3EDE0' },
        line: '#E2DACA',
        ink: { DEFAULT: '#1C2320', soft: '#434b46', faint: '#5A635E' },
      },
      fontFamily: {
        // Albert Sans for reading text, forms and amounts; Marcellus for headings (see index.css).
        sans: ['"Albert Sans"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        display: ['"Albert Sans"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        serif: ['"Marcellus"', '"Noto Serif Devanagari"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: 'none',
        lift: '0 2px 4px rgba(7,59,50,.05), 0 16px 40px -16px rgba(7,59,50,.28)',
        gold: 'none',
      },
      keyframes: {
        blurIn: { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        fillX: { '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } },
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(10px)' }, '100%': { opacity: 1, transform: 'none' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        slideIn: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'none' } },
        float: { '0%,100%': { transform: 'translate3d(0,0,0)' }, '50%': { transform: 'translate3d(0,-10px,0)' } },
        shine: { '0%': { transform: 'translateX(-120%) skewX(-20deg)' }, '100%': { transform: 'translateX(220%) skewX(-20deg)' } },
        spin3d: { '0%': { transform: 'rotateY(0deg)' }, '100%': { transform: 'rotateY(360deg)' } },
        kenburns: { '0%': { transform: 'scale(1.0)' }, '100%': { transform: 'scale(1.06)' } },
        progress: { '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } },
        driveIn: { '0%': { transform: 'translate3d(-60%,0,0)', opacity: 0 }, '100%': { transform: 'none', opacity: 1 } },
      },
      animation: {
        blurIn: 'blurIn .6s cubic-bezier(.2,.7,.2,1) both',
        fadeUp: 'fadeUp .2s ease-out both',
        fillX: 'fillX .6s cubic-bezier(.2,.7,.2,1) both',
        marquee: 'marquee 38s linear infinite',
        slideIn: 'slideIn .2s ease-out both',
        float: 'float 6s ease-in-out infinite',
        shine: 'shine 2.8s ease-in-out infinite',
        driveIn: 'driveIn 1.6s cubic-bezier(.2,.7,.2,1) both',
      },
    },
  },
  plugins: [({ addVariant }) => {
    addVariant('tight', '@media (min-width: 1280px) and (max-width: 1359.98px)'); // small laptops: the full menu shows but has little room
    addVariant('phone', '@media (max-width: 429.98px)');
    addVariant('phone-sm', '@media (max-width: 359.98px)');
  }],
};
