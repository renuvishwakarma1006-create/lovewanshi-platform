import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { startHindi, stopHindi } from './domTranslate';
import { DICT, EN, type DictKey, type Lang } from './dict';

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (k: DictKey) => string }
const I18nCtx = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('lw.lang') as Lang) || 'en');
  useEffect(() => {
    localStorage.setItem('lw.lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);
  // Translate everything rendered on the page, not only text that goes through t().
  useLayoutEffect(() => {
    if (lang === 'hi') startHindi(); else stopHindi();
  }, [lang]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (k) => DICT[lang][k] ?? EN[k] ?? k }), [lang]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}
export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error('useI18n outside provider');
  return c;
}
