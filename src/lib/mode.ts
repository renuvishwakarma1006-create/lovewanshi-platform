/**
 * Data mode.
 *  - live: the website and dashboards read and write the Supabase database (default)
 *  - demo: the Phase 1 sample data held in the browser, with the demo role switcher
 * Switching reloads the page so every module starts on the right clock and data.
 */
export type DataMode = 'live' | 'demo';
const KEY = 'lw.mode';

function readMode(): DataMode {
  const forced = import.meta.env.VITE_DATA_MODE;
  if (forced === 'demo' || forced === 'live') return forced;
  try {
    const q = new URLSearchParams(window.location.search).get('mode');
    if (q === 'demo' || q === 'live') { localStorage.setItem(KEY, q); return q; }
    return localStorage.getItem(KEY) === 'demo' ? 'demo' : 'live';
  } catch {
    return 'live';
  }
}

export const DATA_MODE: DataMode = readMode();
export const isLive = DATA_MODE === 'live';

export function switchMode(mode: DataMode, path = '/') {
  localStorage.setItem(KEY, mode);
  window.location.assign(path);
}
