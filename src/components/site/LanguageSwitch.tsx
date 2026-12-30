import { useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '@/i18n/I18nProvider';
import { cn } from '@/lib/format';
import { hasHindiPage, stripHindi, toHindi } from '@/lib/seo';

/** The Hindi letters every phone and computer has: an English page need not load a 118 KB font for one word. */
const OWN_HINDI = "'Nirmala UI', 'Kohinoor Devanagari', 'Devanagari Sangam MN', 'Noto Sans Devanagari UI', system-ui, sans-serif";

export function LanguageSwitch({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useI18n();
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  // website pages have their own Hindi address (/hi/…); switching language moves between the two
  const choose = (l: 'en' | 'hi') => {
    setLang(l);
    const plain = stripHindi(pathname);
    if (!hasHindiPage(plain)) return;
    const target = l === 'hi' ? toHindi(plain) : plain;
    const q = new URLSearchParams(search); q.delete('lang');
    const qs = q.toString();
    if (target !== pathname || search.includes('lang=')) navigate(`${target}${qs ? `?${qs}` : ''}${hash}`);
  };
  return (
    <div className={cn('flex rounded-md p-0.5 text-sm font-semibold', dark ? 'bg-white/10' : 'bg-navy-50')} role="group" aria-label="Language">
      {(['en', 'hi'] as const).map((l) => (
        <button key={l} onClick={() => choose(l)} aria-pressed={lang === l} style={l === 'hi' ? { fontFamily: OWN_HINDI } : undefined}
          className={cn('min-h-[36px] min-w-[40px] rounded px-2 transition-colors', lang === l ? 'bg-gold-300 text-navy-900' : dark ? 'text-white/85 hover:text-white' : 'text-navy-700 hover:text-navy-900')}>
          {l === 'en' ? 'EN' : 'हिं'}
        </button>
      ))}
    </div>
  );
}
