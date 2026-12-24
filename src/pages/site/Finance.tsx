import { CheckCircle2, Circle, FileText } from 'lucide-react';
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
            {i < FIN_STEPS.length - 1 && <span className={cn('absolute', compact ? 'left-1/2 top-3 h-0.5 w-full' : 'left-3 top-7 h-full w-0.5 sm:left-1/2 sm:top-3 sm:h-0.5 sm:w-full', i < idx ? 'bg-emerald-500' : 'bg-[#e4e7ee]')} />}
            <span className={cn('relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', done ? 'bg-emerald-500 text-white' : cur ? (status === 'rejected' ? 'bg-red-500 text-white' : 'bg-gold-400 text-navy-900 ring-4 ring-gold-100') : 'bg-white text-slate-300 ring-1 ring-[#e4e7ee]')}>
              {done ? <CheckCircle2 size={14} /> : <Circle size={8} className="fill-current" />}
            </span>
            <div className={compact ? 'mt-1.5' : 'sm:mt-2'}>
              <p className={cn('font-semibold', compact ? 'text-[10.5px] leading-tight' : 'text-sm', cur || done ? 'text-ink' : 'text-ink-faint')}>{cur && status === 'rejected' ? 'Rejected' : s.label}</p>
              {!compact && <p className="mt-0.5 text-xs text-ink-faint sm:px-2">{s.text}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Finance() {
  const { t } = useI18n();
  const { state } = useStore();
  return (
    <>
      <FinanceHero />
      <section className="bg-surface-muted py-12">
        <div className="container-x mb-8"><EmiPlanner /></div>
        <div id="apply" className="container-x grid scroll-mt-28 gap-8 lg:grid-cols-[1.4fr_1fr]">
          <Card title={t('form.finance.title')} subtitle="Takes about 2 minutes · this is an enquiry, not a loan application">
            <FinanceForm />
          </Card>
          <div className="space-y-6">
            <Card title="Documents usually required">
              <ul className="space-y-2.5 text-sm">
                {GENERAL_DOCUMENTS.map((d) => <li key={d} className="flex items-start gap-2.5"><FileText size={15} className="mt-0.5 shrink-0 text-gold-600" />{d}</li>)}
              </ul>
              <p className="mt-3 text-[12px] text-ink-faint">Final requirements depend on the lender and your application. Please don’t send documents with the enquiry — we request them securely later.</p>
            </Card>
          </div>
        </div>
        <div className="container-x mt-8">
          <Card title="How enquiry tracking works" subtitle="You can follow every step in My account → Finance. Approval is decided only by the lender.">
            <div className="flex flex-wrap gap-2 text-xs">{ENQUIRY_STATUSES.map((s) => <span key={s.id} className="chip bg-surface-muted text-ink-soft">{s.label}</span>)}</div>
          </Card>
        </div>
        <div className="container-x mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[26px]">Our banking & finance partners</h2>
            <Link to="/finance-partners" className="btn btn-md btn-navy">View all partners</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            {state.banks.map((b) => <Link key={b.id} to="/finance-partners" className="card p-4 text-sm font-semibold leading-tight hover:border-gold-400">{b.name}{b.rate && <span className="mt-1 block text-xs font-normal text-ink-faint">{b.rate}</span>}</Link>)}
          </div>
          <p className="mt-5 rounded-2xl border border-line bg-white p-4 text-[12.5px] leading-relaxed text-ink-soft">{DISCLAIMER}</p>
        </div>
      </section>
    </>
  );
}
