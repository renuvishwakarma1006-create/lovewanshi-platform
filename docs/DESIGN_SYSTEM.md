# Design system: "Showroom"

One look for the website and all dashboards. The values live in `tailwind.config.js` and `src/styles/index.css`; use the names below, not new values.

**Colours.** Deep emerald `navy-900` (#073B32) for the main action, dark areas and headings on light. Champagne gold: `gold-300` for solid gold buttons on emerald and thin lines, `gold-700` (#7a5f26) for gold words on a light background. Never write words in bright gold on white. Page `brand-ivory`, bands `brand-cream`, lines `line`, words `ink`, `ink-soft`, `ink-faint`. Red, amber and green are for status only.

**Letters.** Marcellus for all headings; page headings and the section headings of the website are in capitals. Albert Sans for everything else, including card titles (class `plain`) and all figures (class `figure`). Hindi: Noto Serif Devanagari headings, Noto Sans Devanagari text. Sizes: 13, 14, 16, 18, 20, 24, 30, 38, 46, 56, 72 px (`text-xs` to `text-7xl`). Nothing below 13px on pages (chart axis labels may be smaller).

**Shape.** Corners 6px (`rounded-md`), small parts 3–4px. Lines, not shadows; `shadow-lift` only for things that float (menus, windows). No gradients behind words, no blurred glows.

**Buttons.** `btn btn-md|btn-lg` with `btn-navy` (main action on light), `btn-gold` (main action on emerald, or the send button of a form), `btn-outline`, `btn-outline-dark` (on emerald). One solid main action in each area. Main buttons are at least 44px high.

**Page openings.** `PageHero` (cream band) for lists and information, `SplitHero` (words on emerald beside a picture) for finance and service. Words never sit on a photo.

**Fields.** `input` (48px) in forms, `h-11` (44px) in filter rows, so that search box, lists and buttons in one row are equally high. The edge is `--field` (3:1 on white, ivory and cream). A list to choose from gets its arrow from `select` (the `Select` component has it).

**Keyboard ring.** `--ring`: emerald on light areas, champagne inside emerald ones. It is set by the area, so a new emerald area needs `bg-navy-900`, `hero-panel` or `on-dark`.

**Nothing to show.** `EmptyState` (in a card) and `EmptyBlock` (on its own): a line drawing, a short title, one sentence, at most one button. Drawings (`Figure.tsx`, Hairline by Lucas Marques, MIT) are fetched only then: `drawer` empty list, `loupe` nothing found, `basket` nothing chosen, `rail` nothing in stock, `plot` no figures yet, `plug` no connection, `query` does not exist. Small lists inside an overview card use one quiet sentence instead.

**Filter rows.** Filters first. With `foot`, a second row holds the count on the left and the actions on the right, the main action last.

**Charts.** Things that are counted have whole numbers on the scale.

**Tables.** Use `table-x`. In the dashboards `useTableLabels()` copies the column titles to the cells, and phones show each row as a small list.

**Dashboards.** Up to four main cards (`StatCard`), other figures together in `StatStrip`. RC limits: one bar for the whole limit; the striped part is recovery waiting for verification. Status is always a word and a colour.

**Movement.** One system, no animation library: `src/motion/motion.ts` decides *when*, `src/styles/motion.css` does the moving (transform, opacity, clip-path). Do not add Motion, GSAP or a second system next to it.
- *Entrances:* put `data-m` on an element; it plays once when it scrolls into view. Kinds: `up`, `fade`, `card`, `turn`, `title`, `wipe` / `wipe-right` / `wipe-up` (pictures), `draw` (icons), `art` (vehicle line drawings, `LineArt`), `list`, `logos`, `drive`, `steps`, `chart`. Give neighbouring sections different kinds.
- *Loops* (`data-loop`: warm light and glass panes on emerald, light on the road lines, glint on gold) run only while on screen. The pause button on the homepage stops them there (`html.m-still`).
- *Mouse:* `data-tilt` leans a card a few degrees, `data-spot` moves a soft light. Never on phones.
- *Scroll-tied:* homepage showroom, the tractor on the service steps, picture drift. Browsers without scroll timelines show the finished state.
- *Dashboards:* short only (0.25-0.45s). Figures may roll in, but the text is the real value from the first moment; never count through invented amounts.
- *Closing windows and menus:* `Pop` / `useGhostExit` fades a lifeless copy; the real one is already gone.
- *Small touches:* `RoadLoader` is the one loading picture (light on a road line); `m-dash` draws the short gold rule by a heading; `tap` gives a press reaction; `menu-row`, `burger` and `foot-link` belong to the menu and footer. Page changes are a short fade, then the first sections settle.
- *Phones:* the same entrances, with smaller distances and shorter times. No hover effects, a light press instead.
- *Reduced motion:* nothing waits, nothing moves, slides stand still. `html.m-on` is not set, so every page is complete at once.

**Words.** The visible English text is the key for the Hindi text (`src/i18n/hi.ts`). If you change a sentence, change its key there too.
