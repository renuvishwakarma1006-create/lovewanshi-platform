import { useI18n } from '@/i18n/I18nProvider';
import { cn } from '@/lib/format';

export function LanguageSwitch({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={cn('flex rounded-full p-0.5 text-[11px] font-semibold', dark ? 'bg-white/10' : 'bg-navy-50')} role="group" aria-label="Language">
      {(['en', 'hi'] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l}
          className={cn('rounded-full px-2.5 py-1 transition', lang === l ? 'bg-gold-300 text-navy-900' : dark ? 'text-white/70 hover:text-white' : 'text-navy-700 hover:text-navy-900')}>
          {l === 'en' ? 'EN' : 'हिं'}
        </button>
      ))}
    </div>
  );
}
