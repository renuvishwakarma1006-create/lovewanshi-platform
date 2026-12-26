import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { hindiReady, loadHindi, startHindi, stopHindi } from './domTranslate';
import { DICT, EN, type DictKey, type Lang } from './dict';

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (k: DictKey) => string }
const I18nCtx = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  // a Hindi address (/hi/…) or ?lang=hi / ?lang=en in a link wins over the saved choice
  const [lang, setLang] = useState<Lang>(() => {
    const p = window.location.pathname;
    if (p === '/hi' || p.startsWith('/hi/')) return 'hi';
    const q = new URLSearchParams(window.location.search).get('lang');
    return q === 'hi' || q === 'en' ? q : ((localStorage.getItem('lw.lang') as Lang) || 'en');
  });
  useEffect(() => {
    localStorage.setItem('lw.lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);
  // Translate everything rendered on the page, not only text that goes through t().
  useLayoutEffect(() => {
    if (lang === 'hi') startHindi(); else stopHindi();
  }, [lang]);
  // headings translated in React (MixTitle) re-render once the Hindi dictionary has downloaded
  const [hiReady, setHiReady] = useState(hindiReady);
  useEffect(() => { if (lang === 'hi' && !hiReady) void loadHindi().then(() => setHiReady(true)); }, [lang, hiReady]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (k) => DICT[lang][k] ?? EN[k] ?? k }), [lang, hiReady]); // eslint-disable-line react-hooks/exhaustive-deps
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}
export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error('useI18n outside provider');
  return c;
}
