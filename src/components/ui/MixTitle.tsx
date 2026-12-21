import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import { translatePhrase } from '@/i18n/domTranslate';
import { cn } from '@/lib/format';

/**
 * Heading with weight contrast: the lead-in words are light, the last word is
 * heavy (e.g. "Featured **vehicles**"), optionally with a gold brush stroke
 * under the heavy word. Non-string titles render unchanged.
 * Strings are translated here (and the result marked no-translate) because
 * splitting them would stop the page translator from matching the phrase.
 */
export function MixTitle({ children, swash, className, light = 'font-light text-navy-900', heavy = 'font-extrabold text-navy-900' }: {
  children: ReactNode; swash?: boolean; className?: string; light?: string; heavy?: string;
}) {
  const { lang } = useI18n();
  if (typeof children !== 'string') return <>{children}</>;
  const text = lang === 'hi' ? (translatePhrase(children) ?? children) : children;
  const words = text.trim().split(/\s+/);
  const last = words.pop() ?? '';
  return (
    <span className={className} data-no-translate>
      {words.length > 0 && <span className={light}>{words.join(' ')} </span>}
      <span className={cn('relative inline-block', heavy)}>
        {last}
        {swash && (
          <svg viewBox="0 0 120 12" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-1.5 left-0 h-[9px] w-full" aria-hidden>
            <path d="M2 8 C30 3 70 2 118 5 C90 6 50 8 6 11 Z" fill="#C5A052" opacity=".85" />
          </svg>
        )}
      </span>
    </span>
  );
}
