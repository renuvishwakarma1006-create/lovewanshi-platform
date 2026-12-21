import { useState } from 'react';
import { CheckCircle2, Circle, FileText } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { FinanceForm } from '@/components/shared/Forms';
import { Card, StatusBadge } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { inr, cn } from '@/lib/format';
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

function EmiCalculator() {
  const [amount, setAmount] = useState(600000);
  const [rate, setRate] = useState(9.5);
  const [months, setMonths] = useState(60);
  const r = rate / 1200;
  const emi = Math.round((amount * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
  const total = emi * months;
  return (
    <Card title="EMI calculator" subtitle="Indicative only — bank decides final terms" className="scroll-mt-28" >
      <div id="emi" className="grid gap-5">
        {[['Loan amount', amount, setAmount, 100000, 4000000, 10000, inr(amount)], ['Interest rate (p.a.)', rate, setRate, 7, 16, 0.25, `${rate}%`], ['Tenure', months, setMonths, 12, 84, 6, `${months} months`]].map(([l, v, setter, min, max, step, label]) => (
          <label key={l as string} className="block">
            <span className="flex justify-between text-sm"><span className="text-ink-soft">{l as string}</span><b>{label as string}</b></span>
            <input type="range" className="mt-2 w-full accent-[#0f0f0f]" value={v as number} min={min as number} max={max as number} step={step as number} onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))} />
          </label>
        ))}
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-navy-900 p-4 text-white">
          <div><p className="text-[11px] text-white/60">Monthly EMI</p><p className="font-display text-xl font-semibold text-gold-400">{inr(emi)}</p></div>
          <div><p className="text-[11px] text-white/60">Total interest</p><p className="font-display text-base font-semibold">{inr(total - amount, true)}</p></div>
          <div><p className="text-[11px] text-white/60">Total payable</p><p className="font-display text-base font-semibold">{inr(total, true)}</p></div>
        </div>
      </div>
    </Card>
  );
}

export default function Finance() {
  const { t } = useI18n();
  const { state } = useStore();
  return (
    <>
      <PageHero eyebrow="Vehicle finance" title={t('sec.finance')} sub={t('sec.finance.sub')} />
      <section className="bg-surface-muted py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1.4fr_1fr]">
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
            <EmiCalculator />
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
