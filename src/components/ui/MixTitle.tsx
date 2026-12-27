import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import { translatePhrase } from '@/i18n/domTranslate';

/**
 * Heading text in the one shared heading style. Strings are translated here
 * (and marked no-translate) so the Hindi heading shows on the first render.
 * Non-string titles render unchanged.
 */
export function MixTitle({ children, className }: { children: ReactNode; className?: string }) {
  const { lang } = useI18n();
  if (typeof children !== 'string') return <>{children}</>;
  return <span className={className} data-no-translate>{lang === 'hi' ? (translatePhrase(children) ?? children) : children}</span>;
}
