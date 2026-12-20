import { useI18n } from '@/i18n/I18nProvider';
import { cn } from '@/lib/format';

export function LanguageSwitch({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={cn('flex border text-[10.5px] font-semibold tracking-[.1em]', dark ? 'border-white/20' : 'border-ink/15')} role="group" aria-label="Language">
      {(['en', 'hi'] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l}
          className={cn('px-2.5 py-1.5 transition', lang === l ? (dark ? 'bg-white text-ink' : 'bg-ink text-white') : dark ? 'text-white/60 hover:text-white' : 'text-ink-soft hover:text-ink')}>
          {l === 'en' ? 'EN' : 'हिं'}
        </button>
      ))}
    </div>
  );
}
