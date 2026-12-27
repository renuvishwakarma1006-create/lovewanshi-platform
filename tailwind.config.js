/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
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
          500: '#C5A052', 600: '#a88538', 700: '#86692b', 800: '#654f22', 900: '#47381a',
        },
        brand: { DEFAULT: '#073B32', forest: '#176B50', gold: '#C5A052', champagne: '#D6C49A', ivory: '#FAF8F2', cream: '#F2EBDD' },
        surface: { DEFAULT: '#ffffff', muted: '#FAF8F2', sunken: '#F2EBDD', cream: '#F2EBDD' },
        line: '#E5DDCE',
        ink: { DEFAULT: '#202522', soft: '#4a524d', faint: '#686F6A' },
      },
      fontFamily: {
        // Every word uses the Calune-style flared serif: Marcellus for text, Gloock for display (see index.css).
        sans: ['"LW Digits"', '"Marcellus"', '"Noto Serif Devanagari"', 'Georgia', 'serif'],
        display: ['"LW Digits"', '"Marcellus"', '"Noto Serif Devanagari"', 'Georgia', 'serif'],
        serif: ['"Gloock"', '"Noto Serif Devanagari"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(7,59,50,.04), 0 8px 24px -12px rgba(7,59,50,.14)',
        lift: '0 2px 6px rgba(7,59,50,.06), 0 28px 60px -24px rgba(7,59,50,.35)',
        gold: '0 10px 24px -10px rgba(197,160,82,.65)',
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem', '3xl': '1.5rem' },
      keyframes: {
        blurIn: { '0%': { opacity: 0, filter: 'blur(12px)', transform: 'translateY(12px)' }, '100%': { opacity: 1, filter: 'blur(0)', transform: 'none' } },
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
        blurIn: 'blurIn .9s cubic-bezier(.2,.7,.2,1) both',
        fadeUp: 'fadeUp .45s ease-out both',
        marquee: 'marquee 38s linear infinite',
        slideIn: 'slideIn .25s ease-out both',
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
