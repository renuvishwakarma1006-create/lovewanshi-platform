import { LenderLogos } from '@/components/site/LenderLogos';
import { CheckCircle2, Circle, FileText } from 'lucide-react';
import { FaqBlock } from '@/components/site/FaqList';
import { FinanceHero } from '@/components/site/FinanceHero';
import { EmiPlanner } from '@/components/site/EmiPlanner';
import { FinanceForm } from '@/components/shared/Forms';
import { Card } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { cn } from '@/lib/format';
import { useI18n } from '@/i18n/I18nProvider';
import type { FinanceStatus } from '@/types';
import { Link } from 'react-router-dom';
import { DISCLAIMER, ENQUIRY_STATUSES, GENERAL_DOCUMENTS } from '@/services/financePartners';
import { FinanceSteps } from '@/components/site/FinanceSteps';
import { FINANCE_PAGES } from '@/lib/finance-pages.js';
import { LineArt, type LineKind } from '@/components/site/LineArt';

const LOAN_ART: Record<string, LineKind> = { 'tractor-loan': 'tractor', 'car-loan': 'car', 'jcb-loan': 'jcb', 'used-vehicle-loan': 'pickup' };

export const FIN_STEPS: { id: FinanceStatus; label: string; text: string }[] = [
  { id: 'submitted', label: 'Submitted', text: 'Application received by Lovewanshi finance desk' },
  { id: 'under-review', label: 'Under review', text: 'Bank is checking eligibility and credit profile' },
  { id: 'documents-required', label: 'Documents required', text: 'Upload or hand over pending documents' },
  { id: 'approved', label: 'Approved', text: 'Loan sanctioned — sign agreement' },
  { id: 'completed', label: 'Completed', text: 'Disbursed and vehicle delivered' },
];

export function FinanceTracker({ status, compact }: { status: FinanceStatus; compact?: boolean }) {
  const idx = status === 'rejected' ? 2 : FIN_STEPS.findIndex((s) => s.id === status);
  return (
    <ol className={cn('grid gap-0', compact ? 'grid-cols-5' : 'sm:grid-cols-5')}>
      {FIN_STEPS.map((s, i) => {
        const done = i < idx || (i === idx && status === 'completed');
        const cur = i === idx && status !== 'completed';
        return (
          <li key={s.id} className={cn('relative flex gap-3', compact ? 'flex-col items-center text-center' : 'pb-5 sm:flex-col sm:items-center sm:pb-0 sm:text-center')}>
            {i < FIN_STEPS.length - 1 && <span className={cn('absolute', compact ? 'left-1/2 top-3 h-0.5 w-full' : 'left-3 top-7 h-full w-0.5 sm:left-1/2 sm:top-3 sm:h-0.5 sm:w-full', i < idx ? 'bg-emerald-500' : 'bg-line')} />}
            <span className={cn('relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', done ? 'bg-emerald-500 text-white' : cur ? (status === 'rejected' ? 'bg-red-500 text-white' : 'bg-gold-400 text-navy-900 ring-4 ring-gold-100') : 'bg-white text-slate-300 ring-1 ring-line')}>
              {done ? <CheckCircle2 size={14} /> : <Circle size={8} className="fill-current" />}
            </span>
            <div className={compact ? 'mt-1.5' : 'sm:mt-2'}>
              <p className={cn('font-semibold', compact ? 'text-xs leading-tight' : 'text-sm', cur || done ? 'text-ink' : 'text-ink-faint')}>{cur && status === 'rejected' ? 'Rejected' : s.label}</p>
              {!compact && <p className="mt-0.5 text-xs text-ink-faint sm:px-2">{s.text}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Finance() {
  const { t, lang } = useI18n();
  const { state } = useStore();
  // only lenders the owner has confirmed as partners are named here
  const confirmed = state.banks.filter((b) => b.official);
  return (
    <>
      <FinanceHero />
      <section className="container-x py-12">
        <h2 className="font-display text-2xl font-semibold">{lang === 'hi' ? 'किस वाहन के लिए लोन चाहिए?' : 'Which loan do you need help with?'}</h2>
        <ul data-m="list" className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          {FINANCE_PAGES.map((p) => (
            <li key={p.slug}><Link to={`/finance/${p.slug}`} className="card group block h-full p-4 sm:p-5">
              <LineArt kind={LOAN_ART[p.slug] ?? 'car'} className="mb-2 h-10 w-auto text-gold-700 sm:mb-4 sm:h-14" />
              <span className="block font-display text-base font-semibold leading-snug text-ink sm:text-lg group-hover:text-navy-700">{lang === 'hi' ? p.hi.h1 : p.en.h1}</span>
              <span className="mt-1.5 hidden text-sm leading-relaxed text-ink-soft sm:block">{(lang === 'hi' ? p.hi.description : p.en.description).split('. ')[0]}.</span>
            </Link></li>
          ))}
          <li><Link to="/gold-loan" className="card group block h-full p-4 sm:p-5">
            <LineArt kind="gold" className="mb-2 h-10 w-auto text-gold-700 sm:mb-4 sm:h-14" />
            <span className="block font-display text-base font-semibold leading-snug text-ink sm:text-lg group-hover:text-navy-700">{lang === 'hi' ? 'गोल्ड लोन सहायता' : 'Gold loan assistance'}</span>
            <span className="mt-1.5 hidden text-sm leading-relaxed text-ink-soft sm:block">{lang === 'hi' ? 'सोने के गहनों पर लोन की पूछताछ में मदद।' : 'Help with a loan enquiry against your gold jewellery.'}</span>
          </Link></li>
        </ul>
        <h2 className="mt-12 font-display text-2xl font-semibold">{lang === 'hi' ? 'लोन पूछताछ कैसे काम करती है' : 'How a finance enquiry works'}</h2>
        <div className="mt-5"><FinanceSteps /></div>
      </section>
      <section className="bg-surface-muted py-12">
        <div className="container-x mb-8" data-m="up"><EmiPlanner /></div>
        <div id="apply" className="container-x grid scroll-mt-28 gap-8 lg:grid-cols-[1.4fr_1fr]">
          <Card title={t('form.finance.title')} subtitle="Takes about 2 minutes · this is an enquiry, not a loan application">
            <FinanceForm />
          </Card>
          <div className="space-y-6">
            <Card title="Documents usually required">
              <ul data-m="list" className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-sm sm:block sm:space-y-2.5">
                {GENERAL_DOCUMENTS.map((d) => <li key={d} className="flex items-start gap-2.5"><FileText size={15} className="mt-0.5 shrink-0 text-gold-600" />{d}</li>)}
              </ul>
              <p className="mt-3 text-xs text-ink-faint">Final requirements depend on the lender and your application. Please don’t send documents with the enquiry — we request them securely later.</p>
            </Card>
          </div>
        </div>
        <div className="container-x mt-8">
          <Card title="How enquiry tracking works" subtitle="You can follow every step in My account → Finance. Approval is decided only by the lender.">
            <div data-m="logos" className="flex flex-wrap gap-2 text-xs">{ENQUIRY_STATUSES.map((s) => <span key={s.id} className="chip bg-surface-muted text-ink-soft">{s.label}</span>)}</div>
          </Card>
        </div>
        <div className="container-x mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl">{confirmed.length ? 'Our finance partners' : 'Banks & finance companies'}</h2>
            <Link to="/finance-partners" className="btn btn-md btn-navy">Banks & finance companies</Link>
          </div>
          {!confirmed.length && <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-soft">We help you apply with banks and finance companies that offer the loan you need. After your enquiry, our finance desk suggests suitable lenders; each lender decides approval, rate and terms.</p>}
          <div data-m="logos" className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            {confirmed.map((b) => <Link key={b.id} to="/finance-partners" className="card p-4 text-sm font-semibold leading-tight hover:border-gold-400">{b.name}{b.rate && <span className="mt-1 block text-xs font-normal text-ink-faint">{b.rate}</span>}</Link>)}
          </div>
          <LenderLogos heading={false} className="mt-5" />
          <p className="mt-5 rounded-2xl border border-line bg-white p-4 text-xs leading-relaxed text-ink-soft">{DISCLAIMER}</p>
        </div>
      </section>
      <FaqBlock groups={['finance', 'documents']} />
    </>
  );
}
