import { CheckCircle2, Circle, FileText } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { EmiPlanner } from '@/components/site/EmiPlanner';
import { FinanceForm } from '@/components/shared/Forms';
import { Card, StatusBadge } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { cn } from '@/lib/format';
import { useI18n } from '@/i18n/I18nProvider';
import type { FinanceStatus } from '@/types';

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
      <PageHero eyebrow="Vehicle finance" title={t('sec.finance')} sub={t('sec.finance.sub')} />
      <section className="bg-surface-muted py-12">
        <div className="container-x mb-8"><EmiPlanner /></div>
        <div id="apply" className="container-x grid scroll-mt-28 gap-8 lg:grid-cols-[1.4fr_1fr]">
          <Card title={t('form.finance.title')} subtitle="Takes about 2 minutes · no impact on your credit score">
            <FinanceForm />
          </Card>
          <div className="space-y-6">
            <figure className="relative overflow-hidden rounded-[22px] bg-[radial-gradient(circle_at_75%_20%,rgba(46,150,104,.55),transparent_55%),linear-gradient(135deg,#052f27,#0a4537_60%,#073B32)] text-white shadow-lift">
              <img src="/images/promo-finance.webp" alt="Finance approved clipboard with car keys" className="absolute inset-y-0 right-0 h-full w-[46%] object-cover" style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 35%)', maskImage: 'linear-gradient(90deg, transparent, #000 35%)' }} />
              <figcaption className="relative max-w-[60%] p-6">
                <p className="text-gradient-amber font-display text-[26px] font-extrabold leading-tight">Easy Finance</p>
                <p className="font-display text-[19px] font-bold">Drive today, pay later</p>
                <p className="mt-2 text-[13.5px] text-white/85">Offers from {state.banks.length || 'multiple'} partner banks &amp; NBFCs.</p>
              </figcaption>
            </figure>
            <Card title="Documents usually required">
              <ul className="space-y-2.5 text-sm">
                {['Aadhaar card & PAN card', 'Bank statement — last 6 months', 'Land records (Khasra / B1) for farmers', 'Income proof / ITR for salaried & business', '2 passport-size photographs', 'Vehicle quotation (we provide)'].map((d) => <li key={d} className="flex items-start gap-2.5"><FileText size={15} className="mt-0.5 shrink-0 text-gold-600" />{d}</li>)}
              </ul>
            </Card>
          </div>
        </div>
        <div className="container-x mt-8">
          <Card title="How application tracking works" subtitle="Every application moves through these stages — you get notified at each step">
            <FinanceTracker status="documents-required" />
            <div className="mt-6 flex flex-wrap gap-2 border-t border-[#eef0f4] pt-4 text-xs text-ink-faint">Possible statuses: {(['submitted', 'under-review', 'documents-required', 'approved', 'rejected', 'completed'] as const).map((s) => <StatusBadge key={s} status={s} />)}</div>
          </Card>
        </div>
        <div className="container-x mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {state.banks.map((b) => (
            <div key={b.id} className="card p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl text-[11px] font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span>
              <p className="mt-3 text-sm font-semibold leading-tight">{b.name}</p>
              <p className="mt-1 text-xs text-ink-faint">{b.rate}</p>
              <p className="mt-2 text-[11px] text-ink-soft">{b.products.join(' · ')}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
