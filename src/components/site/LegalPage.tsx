import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Mail, Phone } from 'lucide-react';
import SEO from '@/lib/seo-routes.json';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { PageHero } from '@/components/site/SiteLayout';

type Lang = 'en' | 'hi';
/** A string is a paragraph, a string[] is a bullet list. */
export interface LegalText { h: string; body: (string | string[])[] }
export interface LegalSection { id: string; en: LegalText; hi: LegalText; after?: ReactNode }
export interface LegalDoc { eyebrow: string; title: string; sub: string; short: string[]; other: [string, string] }

const UI = {
  en: { contents: 'On this page', short: 'In short', updated: 'Last updated:', ask: 'Questions?', askText: 'Call us, write to us or visit us. We are happy to explain anything on this page.', contact: 'Contact page' },
  hi: { contents: 'इस पेज पर', short: 'संक्षेप में', updated: 'आख़िरी बदलाव:', ask: 'कोई सवाल?', askText: 'हमें कॉल करें, लिखें या मिलने आएँ। इस पेज की कोई भी बात हम खुशी से समझाएँगे।', contact: 'संपर्क पेज' },
};

/** Layout of the Terms and Privacy pages: a short summary, a list of contents and numbered sections, in English or Hindi. */
export function LegalPage({ doc, sections, updated }: { doc: Record<Lang, LegalDoc>; sections: LegalSection[]; updated: string }) {
  const { lang } = useI18n();
  const { state } = useStore();
  const l: Lang = lang === 'hi' ? 'hi' : 'en';
  const d = doc[l]; const t = UI[l];
  const phone = state.settings.phone || SEO.site.phone;
  const email = state.settings.email;
  const contents = (
    <ol className="space-y-0.5 text-sm">
      {sections.map((s, i) => (
        <li key={s.id}><a href={`#${s.id}`} className="flex gap-2 rounded-md px-2 py-2 text-ink-soft hover:bg-surface-muted hover:text-ink"><span className="w-5 shrink-0 tabular-nums text-ink-faint">{i + 1}.</span>{s[l].h}</a></li>
      ))}
    </ol>
  );
  return (
    <div data-no-translate>
      <PageHero eyebrow={d.eyebrow} title={d.title} sub={d.sub}>
        <p className="mt-4 text-sm text-ink-faint">{t.updated} {new Date(updated).toLocaleDateString(l === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
      </PageHero>
      <div className="container-x grid gap-8 py-10 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-14 lg:py-14">
        <nav aria-label={t.contents} className="hidden lg:block">
          <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto"><p className="mb-2 px-2 text-sm font-semibold text-ink">{t.contents}</p>{contents}</div>
        </nav>
        <article className="min-w-0 max-w-3xl text-base leading-relaxed text-ink-soft">
          <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
            <h2 className="text-xl text-ink">{t.short}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">{d.short.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
          <details className="group mt-4 rounded-xl border border-line bg-white lg:hidden">
            <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between px-5 font-semibold text-ink [&::-webkit-details-marker]:hidden">{t.contents}<ChevronDown size={18} aria-hidden className="transition-transform group-open:rotate-180" /></summary>
            <div className="border-t border-line p-3">{contents}</div>
          </details>
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-28 border-b border-line py-7 last-of-type:border-b-0">
              <h2 className="text-2xl text-ink">{i + 1}. {s[l].h}</h2>
              {s[l].body.map((b, n) => (Array.isArray(b)
                ? <ul key={n} className="mt-3 list-disc space-y-2 pl-5">{b.map((x) => <li key={x}>{x}</li>)}</ul>
                : <p key={n} className="mt-3">{b}</p>))}
              {s.after}
            </section>
          ))}
          <aside className="mt-4 rounded-xl border border-line bg-brand-cream p-5 sm:p-6">
            <p className="text-lg font-semibold text-ink">{t.ask}</p>
            <p className="mt-1">{t.askText}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`tel:${phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={16} aria-hidden />{phone}</a>
              {email && <a href={`mailto:${email}`} className="btn btn-md btn-outline max-w-full"><Mail size={16} aria-hidden className="shrink-0" /><span className="truncate">{email}</span></a>}
              <Link to="/contact" className="btn btn-md btn-outline">{t.contact}</Link>
              <Link to={d.other[0]} className="btn btn-md btn-outline">{d.other[1]}</Link>
            </div>
          </aside>
        </article>
      </div>
    </div>
  );
}
