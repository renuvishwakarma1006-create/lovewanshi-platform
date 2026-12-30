/**
 * The website's movement, without an animation library: CSS does the moving (src/styles/motion.css),
 * this file only says WHEN. One shared observer marks a part of the page as "seen" the first time it scrolls into view.
 *
 * Mark an element with data-m="<kind>" (see motion.css for the kinds) and it plays its entrance once.
 * Nothing is hidden unless <html> has the class "m-on", which is never set for visitors who ask for reduced motion,
 * so for them (and if this script fails) every page is simply complete from the start.
 */
import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

const query = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null);
export const motionOk = () => { const q = query(); return !!q && !q.matches; };

const WAITING = '[data-m]:not([data-in])';
let started = false;

export function startMotion() {
  if (started || typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
  started = true;
  const root = document.documentElement;
  const mode = () => root.classList.toggle('m-on', motionOk());
  mode();
  query()?.addEventListener?.('change', mode);

  // On a phone a quick flick passes several screens. There, things settle a little before they come into view, all at
  // once and quicker (motion.css), so nobody scrolls through empty space.
  const phone = window.matchMedia('(max-width: 767px)').matches;
  const seen = new IntersectionObserver((entries) => {
    let n = 0; // things that arrive together follow each other instead of moving as one block
    for (const e of entries) {
      if (!e.isIntersecting && !(phone && e.boundingClientRect.bottom < 0)) continue;
      const enough = phone || e.intersectionRatio >= 0.12 || e.intersectionRect.height >= window.innerHeight * 0.2;
      if (!enough) continue;
      const el = e.target as HTMLElement;
      if (phone) el.style.setProperty('--d', '0ms');
      else if (!el.style.getPropertyValue('--d')) el.style.setProperty('--d', `${Math.min(n++, 6) * 80}ms`);
      el.setAttribute('data-in', '');
      seen.unobserve(el);
    }
  }, phone ? { rootMargin: '0px 0px 30% 0px' } : { threshold: [0, 0.12, 0.3] });

  // endless movements (light on the road, glint on gold) run only while they are on screen
  const loops = new IntersectionObserver((entries) => entries.forEach((e) => e.target.toggleAttribute('data-run', e.isIntersecting)));

  const add = (n: Element) => {
    if (n.matches(WAITING)) seen.observe(n);
    if (n.matches('[data-loop]')) loops.observe(n);
    n.querySelectorAll(WAITING).forEach((x) => seen.observe(x));
    n.querySelectorAll('[data-loop]').forEach((x) => loops.observe(x));
  };
  const drop = (n: Element) => {
    if (n.isConnected) return; // only moved
    [n, ...n.querySelectorAll('[data-m],[data-loop]')].forEach((x) => { seen.unobserve(x); loops.unobserve(x); });
  };
  add(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      m.removedNodes.forEach((n) => n instanceof Element && drop(n));
      m.addedNodes.forEach((n) => n instanceof Element && add(n));
    }
  }).observe(document.body, { childList: true, subtree: true });

  // a soft light that follows the mouse on emerald areas (data-spot), and cards that lean towards it (data-tilt)
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let frame = 0;
    document.addEventListener('pointermove', (ev) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!motionOk()) return;
        const el = (ev.target as Element | null)?.closest?.<HTMLElement>('[data-tilt],[data-spot]');
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        el.style.setProperty('--px', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--py', `${(y * 100).toFixed(1)}%`);
        el.style.setProperty('--mx', (x * 2 - 1).toFixed(3));
        el.style.setProperty('--my', (y * 2 - 1).toFixed(3));
      });
    }, { passive: true });
  }
}

/**
 * Goodbye movement for things React removes at once (windows, menus, messages): a lifeless copy stays for a moment and
 * fades away. React has already closed the real one, so forms, focus and the keyboard behave exactly as before.
 */
export function useGhostExit(ref: RefObject<HTMLElement>, ms = 200) {
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (!el?.isConnected || !motionOk() || document.hidden) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const g = el.cloneNode(true) as HTMLElement;
      const cs = getComputedStyle(el);
      // what a copy does not take along: typed text (never passwords) and the scroll position
      const from = el.querySelectorAll<HTMLInputElement>('input,textarea,select'), to = g.querySelectorAll<HTMLInputElement>('input,textarea,select');
      from.forEach((f, i) => { if (f.type !== 'password' && f.type !== 'file' && to[i]) to[i].value = f.value; });
      [g, ...g.querySelectorAll<HTMLElement>('*')].forEach((x) => ['id', 'name', 'for', 'role', 'aria-modal', 'aria-live', 'data-loop'].forEach((a) => x.removeAttribute(a)));
      g.setAttribute('aria-hidden', 'true');
      g.setAttribute('inert', '');
      g.setAttribute('data-no-translate', '');
      g.classList.add('m-ghost');
      Object.assign(g.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, right: 'auto', bottom: 'auto', margin: '0', color: cs.color });
      document.body.appendChild(g);
      const a = el.querySelectorAll('.overflow-y-auto'), b = g.querySelectorAll('.overflow-y-auto');
      a.forEach((x, i) => { if (b[i]) b[i].scrollTop = x.scrollTop; });
      window.setTimeout(() => g.remove(), ms);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * One marker that glides to the chosen item (menu underline, tab line, sidebar row) instead of jumping.
 * `box` holds the items and is positioned; `bar` is the marker. The chosen item is found by aria-current / aria-selected / data-active.
 */
export function useGlide<B extends HTMLElement>(dep: unknown, axis: 'x' | 'y' = 'x') {
  const box = useRef<B>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const place = useCallback((over?: Element | null) => {
    const b = box.current, m = bar.current;
    if (!b || !m) return;
    const el = (over ?? b.querySelector('[data-active="true"],[aria-current="page"],[aria-selected="true"]')) as HTMLElement | null;
    if (!el) { m.style.opacity = '0'; placed.current = false; return; }
    const r = el.getBoundingClientRect(), o = b.getBoundingClientRect();
    const x = r.left - o.left + b.scrollLeft, y = r.top - o.top + b.scrollTop;
    if (!placed.current) m.style.transition = 'none';
    if (axis === 'x') { m.style.width = `${r.width}px`; m.style.transform = `translate3d(${x}px,0,0)`; }
    else { m.style.height = `${r.height}px`; m.style.transform = `translate3d(0,${y}px,0)`; }
    m.style.opacity = '1';
    if (!placed.current) { void m.offsetWidth; m.style.transition = ''; placed.current = true; }
  }, [axis]);
  useLayoutEffect(() => { place(); }, [dep, place]);
  useLayoutEffect(() => {
    const b = box.current;
    if (!b || !('ResizeObserver' in window)) return;
    const ro = new ResizeObserver(() => { placed.current = false; place(); });
    ro.observe(b);
    [...b.children].forEach((c) => c !== bar.current && ro.observe(c)); // labels change width when the web font or Hindi arrives
    return () => ro.disconnect();
  }, [place]);
  return { box, bar, place };
}

/** When a list is filtered or sorted, cards that stay glide from their old place to the new one. `key` changes with the list. */
export function useFlip<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null);
  const old = useRef(new Map<string, [number, number]>());
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) { old.current.clear(); return; }
    const now = new Map<string, [number, number]>();
    const ok = motionOk();
    box.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
      const id = el.dataset.flip!, at: [number, number] = [el.offsetLeft, el.offsetTop], was = old.current.get(id);
      now.set(id, at);
      if (was && el.hasAttribute('data-in')) el.style.animation = 'none'; // its entrance is over; moving it in the list must not play it again
      if (!ok || !was || (was[0] === at[0] && was[1] === at[1])) return;
      const dx = was[0] - at[0], dy = was[1] - at[1];
      if (Math.abs(dy) > window.innerHeight * 1.5) return; // too far to follow with the eye
      el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.22,.8,.2,1)' });
    });
    old.current = now;
  }, [key]);
  useLayoutEffect(() => {
    // a new window width moves every card: forget the old places, so nothing flies on the next filter
    const f = () => { const b = ref.current; old.current.clear(); b?.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => old.current.set(el.dataset.flip!, [el.offsetLeft, el.offsetTop])); };
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return ref;
}
