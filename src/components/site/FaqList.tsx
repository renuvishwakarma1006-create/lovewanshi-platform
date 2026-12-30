import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { FAQ_GROUPS } from '@/lib/faqs.js';
import { cn } from '@/lib/format';

/**
 * Questions and answers (src/lib/faqs.js) in the visitor's language. Each answer is in the page from the start
 * (a <details> element), so it is readable by people, screen readers and search engines. No FAQPage markup:
 * Google shows FAQ rich results only for well-known government and health websites.
 */
export function FaqList({ groups, headings = true, className }: { groups?: string[]; headings?: boolean; className?: string }) {
  const { lang } = useI18n();
  const hi = lang === 'hi';
  const list = groups ? FAQ_GROUPS.filter((g) => groups.includes(g.id)) : FAQ_GROUPS;
  return (
    <div className={cn('space-y-8', className)} data-no-translate>
      {list.map((g) => (
        <section key={g.id} id={g.id} aria-labelledby={`faq-${g.id}`} className="scroll-mt-28">
          {headings && <h2 id={`faq-${g.id}`} className="font-display text-2xl font-semibold text-ink">{hi ? g.hi : g.en}</h2>}
          <div data-m="list" className={cn('divide-y divide-line overflow-hidden rounded-xl border border-line bg-white', headings && 'mt-4')}>
            {g.items.map((it) => {
              const [q, a] = hi ? it.hi : it.en;
              return (
                <details key={it.en[0]} className="group px-5 [&[open]]:pb-4 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-base font-semibold text-ink">
                    <h3 className="plain font-display text-base font-semibold leading-snug">{q}</h3>
                    <ChevronDown size={18} className="mt-0.5 shrink-0 text-gold-700 transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="text-sm leading-relaxed text-ink-soft">{a}</p>
                  {it.links?.length ? (
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {it.links.map(([to, en, hiLabel]) => <Link key={to} to={to} className="font-medium text-navy-700 underline-offset-2 hover:underline">{hi ? hiLabel : en} →</Link>)}
                    </p>
                  ) : null}
                </details>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/** A short FAQ block for a topic page, with a link to the full FAQ page. */
export function FaqBlock({ groups, title }: { groups: string[]; title?: string }) {
  const { lang } = useI18n();
  const hi = lang === 'hi';
  return (
    <section className="container-x py-12" aria-labelledby="faq-block-title">
      <div className="flex flex-wrap items-end justify-between gap-3" data-m="up">
        <h2 id="faq-block-title" className="font-display text-2xl font-semibold">{title ?? (hi ? 'अक्सर पूछे जाने वाले प्रश्न' : 'Frequently asked questions')}</h2>
        <Link to="/faq" className="text-sm font-semibold text-navy-700 hover:underline">{hi ? 'सभी प्रश्न देखें' : 'See all questions'} →</Link>
      </div>
      <FaqList groups={groups} headings={false} className="mt-5" />
    </section>
  );
}
