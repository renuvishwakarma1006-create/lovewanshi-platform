# Design system: "Showroom"

One look for the website and all dashboards. The values live in `tailwind.config.js` and `src/styles/index.css`; use the names below, not new values.

**Colours.** Deep emerald `navy-900` (#073B32) for the main action, dark areas and headings on light. Champagne gold: `gold-300` for solid gold buttons on emerald and thin lines, `gold-700` (#7a5f26) for gold words on a light background. Never write words in bright gold on white. Page `brand-ivory`, bands `brand-cream`, lines `line`, words `ink`, `ink-soft`, `ink-faint`. Red, amber and green are for status only.

**Letters.** Gloock (`font-display`) for page and section headings. Hanken Grotesk for everything else, including card titles (class `plain`) and all figures (class `figure`). Hindi: Noto Serif Devanagari headings, Noto Sans Devanagari text. Sizes: 13, 14, 16, 18, 20, 24, 30, 38, 46, 56, 72 px (`text-xs` to `text-7xl`). Nothing below 13px on pages (chart axis labels may be smaller).

**Shape.** Corners 6px (`rounded-md`), small parts 3–4px. Lines, not shadows; `shadow-lift` only for things that float (menus, windows). No gradients behind words, no blurred glows.

**Buttons.** `btn btn-md|btn-lg` with `btn-navy` (main action on light), `btn-gold` (main action on emerald, or the send button of a form), `btn-outline`, `btn-outline-dark` (on emerald). One solid main action in each area. Main buttons are at least 44px high.

**Page openings.** `PageHero` (cream band) for lists and information, `SplitHero` (words on emerald beside a picture) for finance and service. Words never sit on a photo.

**Tables.** Use `table-x`. In the dashboards `useTableLabels()` copies the column titles to the cells, and phones show each row as a small list.

**Dashboards.** Up to four main cards (`StatCard`), other figures together in `StatStrip`. RC limits: one bar for the whole limit; the striped part is recovery waiting for verification. Status is always a word and a colour.

**Movement.** Short and only once: hover 0.2–0.25s, page parts 0.4s, RC bar 0.6s. All of it stops for visitors who ask for reduced motion.

**Words.** The visible English text is the key for the Hindi text (`src/i18n/hi.ts`). If you change a sentence, change its key there too.
