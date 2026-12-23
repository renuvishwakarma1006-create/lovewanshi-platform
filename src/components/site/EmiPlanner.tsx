import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, BadgeCheck, CalendarRange, CheckCircle2, Gauge, IndianRupee, Percent, Share2, Sparkles, Table2, BarChart3, Wheat } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { cn, inr } from '@/lib/format';
import { WaIcon } from './WhatsAppButton';
import type { Bank } from '@/types';

/* Chart series (validated categorical slots 1 & 2 on the light surface). */
const C_PRINCIPAL = '#176B50';
const C_INTEREST = '#C5A052';

type Freq = 1 | 3 | 6;
const FREQS: { id: Freq; label: string; sub: string }[] = [
  { id: 1, label: 'Monthly', sub: 'Salaried & business' },
  { id: 3, label: 'Quarterly', sub: 'Seasonal income' },
  { id: 6, label: 'Half-yearly', sub: 'Matches crop cycle' },
];
const TENURES = [12, 24, 36, 48, 60, 72, 84];
const DOWNS = [10, 15, 20, 25, 30, 40];

export const minRate = (b: Bank) => parseFloat(b.rate.match(/[\d.]+/)?.[0] ?? 'NaN');
/** Only partners with a verified, published rate take part in rate comparisons. */
export const hasRate = (b: Bank) => Number.isFinite(minRate(b));

/** Equal instalment for a loan repaid every `freq` months over `months`. */
export function instalment(loan: number, ratePa: number, months: number, freq: Freq = 1) {
  const n = Math.max(1, Math.round(months / freq));
  const r = (ratePa / 100) * (freq / 12);
  if (loan <= 0) return 0;
  if (r === 0) return loan / n;
  const f = Math.pow(1 + r, n);
  return (loan * r * f) / (f - 1);
}

function schedule(loan: number, ratePa: number, months: number, freq: Freq) {
  const n = Math.max(1, Math.round(months / freq));
  const r = (ratePa / 100) * (freq / 12);
  const inst = instalment(loan, ratePa, months, freq);
  const years: { year: number; principal: number; interest: number; balance: number }[] = [];
  let bal = loan;
  for (let i = 0; i < n; i++) {
    const int = bal * r;
    const pr = Math.min(bal, inst - int);
    bal = Math.max(0, bal - pr);
    const y = Math.floor((i * freq) / 12);
    if (!years[y]) years[y] = { year: y + 1, principal: 0, interest: 0, balance: 0 };
    years[y].principal += pr;
    years[y].interest += int;
    years[y].balance = bal;
  }
  return years;
}

/** Smoothly counts to the target value (instant when reduced motion is on). */
function useCountUp(target: number, ms = 600) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(target); from.current = target; return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (target - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target, ms]);
  return v;
}

function Range({ label, icon, value, min, max, step, onChange, display, marks }: {
  label: string; icon: React.ReactNode; value: number; min: number; max: number; step: number; onChange: (n: number) => void; display: React.ReactNode; marks?: [string, string];
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[13.5px] font-medium text-ink-soft"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-50 text-navy-700">{icon}</span>{label}</span>
        <span className="font-display text-[15px] font-bold text-ink">{display}</span>
      </span>
      <input type="range" className="range mt-3" style={{ '--p': `${pct}%` } as React.CSSProperties} value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      {marks && <span className="mt-1 flex justify-between text-[11px] text-ink-faint"><span>{marks[0]}</span><span>{marks[1]}</span></span>}
    </label>
  );
}

function Donut({ principal, interest }: { principal: number; interest: number }) {
  const [hover, setHover] = useState<'p' | 'i' | null>(null);
  const total = principal + interest || 1;
  const R = 70, W = 22, CIRC = 2 * Math.PI * R, GAP = 2.5;
  const pLen = (principal / total) * CIRC;
  const iLen = CIRC - pLen;
  const seg = (len: number, offset: number, color: string, id: 'p' | 'i', name: string, val: number) => (
    <circle cx="90" cy="90" r={R} fill="none" stroke={color} strokeWidth={hover === id ? W + 5 : W}
      strokeDasharray={`${Math.max(0, len - GAP)} ${CIRC}`} strokeDashoffset={-offset} transform="rotate(-90 90 90)"
      className="cursor-pointer transition-[stroke-width,stroke-dasharray] duration-500" onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}>
      <title>{`${name}: ${inr(Math.round(val))} (${Math.round((val / total) * 100)}%)`}</title>
    </circle>
  );
  const show = hover === 'p' ? ['Principal', principal] : hover === 'i' ? ['Interest', interest] : ['Total payable', total];
  return (
    <div className="relative mx-auto h-[180px] w-[180px]">
      <svg viewBox="0 0 180 180" className="h-full w-full" role="img" aria-label={`Principal ${inr(Math.round(principal))}, interest ${inr(Math.round(interest))}`}>
        <circle cx="90" cy="90" r={R} fill="none" stroke="#F2EBDD" strokeWidth={W} />
        {seg(pLen, 0, C_PRINCIPAL, 'p', 'Principal', principal)}
        {seg(iLen, pLen, C_INTEREST, 'i', 'Interest', interest)}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11.5px] text-ink-faint">{show[0] as string}</span>
        <span className="font-display text-[19px] font-extrabold text-ink">{inr(Math.round(show[1] as number), true)}</span>
        {hover && <span className="text-[11px] text-ink-faint">{Math.round(((show[1] as number) / total) * 100)}%</span>}
      </div>
    </div>
  );
}

function YearChart({ rows }: { rows: ReturnType<typeof schedule> }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...rows.map((r) => r.principal + r.interest), 1);
  const H = 210;
  const ticks = [0, 0.5, 1].map((k) => max * k);
  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="flex h-[210px] flex-col justify-between pb-0 text-right text-[10.5px] text-ink-faint">{[...ticks].reverse().map((t) => <span key={t} className="-translate-y-1.5">{inr(Math.round(t), true)}</span>)}</div>
        <div className="relative flex-1">
          {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: `${(t / max) * H}px` }} />)}
          <div className="relative flex h-[210px] items-end gap-[6px] sm:gap-3">
            {rows.map((r, i) => {
              const ph = (r.principal / max) * H, ih = (r.interest / max) * H;
              return (
                <button key={r.year} type="button" className="group relative flex h-full flex-1 flex-col justify-end outline-none" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                  aria-label={`Year ${r.year}: principal ${inr(Math.round(r.principal))}, interest ${inr(Math.round(r.interest))}`}>
                  <span className={cn('mx-auto flex w-full max-w-[46px] flex-col justify-end gap-[2px] transition-opacity', hover !== null && hover !== i && 'opacity-45')}>
                    <span className="block w-full rounded-t-[4px] transition-all duration-500" style={{ height: ih, background: C_INTEREST }} />
                    <span className="block w-full transition-all duration-500" style={{ height: ph, background: C_PRINCIPAL }} />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-[6px] sm:gap-3">{rows.map((r) => <span key={r.year} className="flex-1 text-center text-[11px] text-ink-faint">Y{r.year}</span>)}</div>
          {hover !== null && rows[hover] && (
            <div className="pointer-events-none absolute -top-2 z-10 w-[170px] -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-white p-3 text-[12px] shadow-lift"
              style={{ left: `${((hover + 0.5) / rows.length) * 100}%` }}>
              <p className="font-display font-bold text-ink">Year {rows[hover].year}</p>
              <p className="mt-1 flex justify-between"><span className="flex items-center gap-1.5 text-ink-soft"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C_PRINCIPAL }} />Principal</span><b>{inr(Math.round(rows[hover].principal), true)}</b></p>
              <p className="flex justify-between"><span className="flex items-center gap-1.5 text-ink-soft"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C_INTEREST }} />Interest</span><b>{inr(Math.round(rows[hover].interest), true)}</b></p>
              <p className="mt-1 flex justify-between border-t border-line pt-1 text-ink-soft">Balance left<b className="text-ink">{inr(Math.round(rows[hover].balance), true)}</b></p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmiPlanner() {
  const { state } = useStore();
  const [params] = useSearchParams();
  const vehicles = useMemo(() => state.vehicles.filter((v) => v.status !== 'sold' && v.financeAvailable), [state.vehicles]);
  const banks = useMemo(() => state.banks.filter((b) => hasRate(b) && b.products.some((p) => !/gold/i.test(p))).sort((a, b) => minRate(a) - minRate(b)), [state.banks]);

  const [vehicleId, setVehicleId] = useState(params.get('vehicle') ?? '');
  const picked = vehicles.find((v) => v.id === vehicleId);
  const [price, setPrice] = useState(picked?.price ?? 800000);
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(9.5);
  const [months, setMonths] = useState(60);
  const [freq, setFreq] = useState<Freq>(1);
  const [income, setIncome] = useState(0);
  const [view, setView] = useState<'chart' | 'table'>('chart');

  useEffect(() => { if (picked) setPrice(picked.price); }, [picked]);
  useEffect(() => { // opened from a vehicle page with #emi
    if (window.location.hash !== '#emi') return;
    const id = window.setTimeout(() => document.getElementById('emi')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => { // farm machinery: suggest the crop-cycle plan
    if (picked && ['tractor', 'harvester'].includes(picked.category)) setFreq(6);
  }, [picked]);

  const downAmt = Math.round((price * down) / 100);
  const loan = Math.max(0, price - downAmt);
  const inst = instalment(loan, rate, months, freq);
  const n = Math.round(months / freq);
  const total = inst * n;
  const interest = Math.max(0, total - loan);
  const rows = useMemo(() => schedule(loan, rate, months, freq), [loan, rate, months, freq]);
  const shown = useCountUp(Math.round(inst));
  const monthlyEq = inst / freq;
  const ratio = income > 0 ? monthlyEq / income : 0;
  const bankRows = banks.map((b) => ({ b, r: minRate(b), inst: instalment(loan, minRate(b), months, freq) }));
  const best = bankRows[0];
  const worst = bankRows[bankRows.length - 1];
  const fLabel = FREQS.find((f) => f.id === freq)!;
  const unit = freq === 1 ? '/month' : freq === 3 ? '/quarter' : '/6 months';

  const share = `My vehicle loan plan from Lovewanshi:\n${picked ? `${picked.brand} ${picked.model}\n` : ''}Price ${inr(price)} · Down payment ${inr(downAmt)} (${down}%)\nLoan ${inr(loan)} at ${rate}% for ${months} months\nInstalment ${inr(Math.round(inst))} ${unit}\nTotal interest ${inr(Math.round(interest))}`;

  return (
    <section id="emi" className="scroll-mt-28 overflow-hidden rounded-[26px] border border-line bg-white shadow-lift">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-gradient-to-r from-brand-ivory via-white to-brand-ivory px-6 py-5">
        <div>
          <p className="font-caps flex items-center gap-2 text-[11.5px] text-gold-700"><Sparkles size={14} />Smart loan planner</p>
          <h2 className="font-display text-[26px] font-extrabold text-ink">EMI calculator</h2>
        </div>
        <p className="max-w-sm text-[12.5px] text-ink-faint">Indicative figures at a fixed rate. The bank decides final terms after checking your documents.</p>
      </div>

      <div className="grid lg:grid-cols-[1fr_1.15fr]">
        {/* ---------------- inputs ---------------- */}
        <div className="space-y-6 border-line p-6 lg:border-r">
          <label className="block">
            <span className="label">Pick a vehicle from our stock (optional)</span>
            <select className="input" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              <option value="">Enter a price manually</option>
              {['tractor', 'car', 'pickup', 'matador', 'jcb', 'harvester'].map((c) => {
                const list = vehicles.filter((v) => v.category === c);
                return list.length ? <optgroup key={c} label={c === 'jcb' ? 'JCB' : c[0].toUpperCase() + c.slice(1) + 's'}>{list.map((v) => <option key={v.id} value={v.id}>{v.brand} {v.model} · {inr(v.price, true)}</option>)}</optgroup> : null;
              })}
            </select>
          </label>

          <Range label="Vehicle price" icon={<IndianRupee size={14} />} value={price} min={100000} max={5000000} step={10000} onChange={(v) => { setPrice(v); setVehicleId(''); }} display={inr(price)} marks={['₹1 L', '₹50 L']} />

          <div>
            <Range label="Down payment" icon={<Wheat size={14} />} value={down} min={0} max={60} step={1} onChange={setDown} display={<>{inr(downAmt)} <span className="text-[12px] font-semibold text-ink-faint">({down}%)</span></>} />
            <div className="mt-2 flex flex-wrap gap-1.5">{DOWNS.map((d) => <button key={d} type="button" onClick={() => setDown(d)} className={cn('chip border', down === d ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>{d}%</button>)}</div>
          </div>

          <div>
            <Range label="Interest rate (p.a.)" icon={<Percent size={14} />} value={rate} min={7} max={18} step={0.05} onChange={setRate} display={`${rate.toFixed(2)}%`} marks={['7%', '18%']} />
            {banks.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{banks.map((b) => (
              <button key={b.id} type="button" onClick={() => setRate(minRate(b))} className={cn('chip border', Math.abs(rate - minRate(b)) < 0.001 ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>
                <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />{b.short} {minRate(b)}%
              </button>
            ))}</div>}
          </div>

          <div>
            <Range label="Tenure" icon={<CalendarRange size={14} />} value={months} min={12} max={84} step={6} onChange={setMonths} display={`${months} months · ${(months / 12).toFixed(months % 12 ? 1 : 0)} yr`} />
            <div className="mt-2 grid grid-cols-7 gap-1">{TENURES.map((m) => <button key={m} type="button" onClick={() => setMonths(m)} className={cn('rounded-lg py-1.5 text-[12px] font-semibold transition', months === m ? 'bg-navy-900 text-white' : 'bg-brand-ivory text-ink-soft hover:bg-gold-100')}>{`${m / 12}y`}</button>)}</div>
          </div>

          <div>
            <p className="label">Repayment schedule</p>
            <div className="grid grid-cols-3 gap-2">
              {FREQS.map((f) => (
                <button key={f.id} type="button" onClick={() => setFreq(f.id)} aria-pressed={freq === f.id}
                  className={cn('rounded-xl border p-2.5 text-left transition', freq === f.id ? 'border-navy-900 bg-navy-900 text-white shadow-card' : 'border-line bg-white hover:border-navy-300')}>
                  <span className="block text-[13px] font-bold">{f.label}</span>
                  <span className={cn('block text-[11px]', freq === f.id ? 'text-white/70' : 'text-ink-faint')}>{f.sub}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ---------------- results ---------------- */}
        <div className="space-y-5 bg-brand-ivory/60 p-6">
          <div className="relative overflow-hidden rounded-[20px] bg-[radial-gradient(circle_at_85%_0%,rgba(46,150,104,.55),transparent_55%),linear-gradient(135deg,#052f27,#0a4537_60%,#073B32)] p-5 text-white shadow-lift">
            <p className="text-[12.5px] text-white/70">Your {fLabel.label.toLowerCase()} instalment</p>
            <p className="mt-1 flex items-baseline gap-2"><span className="text-gradient-amber figure text-[44px] leading-none"><span className="rupee">₹</span>{inr(Math.round(shown)).slice(1)}</span><span className="text-[13px] text-white/70">{unit}</span></p>
            <p className="mt-2 text-[12.5px] text-white/75">{n} instalments · loan {inr(loan)}{freq !== 1 && <> · about {inr(Math.round(monthlyEq))} a month</>}</p>
            {picked && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px]"><BadgeCheck size={13} className="text-gold-300" />{picked.brand} {picked.model}</p>}
          </div>

          <div className="grid items-center gap-4 rounded-[20px] border border-line bg-white p-5 sm:grid-cols-[180px_1fr]">
            <Donut principal={loan} interest={interest} />
            <div className="space-y-3">
              {[[C_PRINCIPAL, 'Principal (loan)', loan], [C_INTEREST, 'Total interest', interest]].map(([c, l, v]) => (
                <div key={l as string} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[13.5px] text-ink-soft"><i className="h-3 w-3 rounded-[4px]" style={{ background: c as string }} />{l as string}</span>
                  <b className="font-display text-[15px] text-ink">{inr(Math.round(v as number))}</b>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3"><span className="text-[13.5px] text-ink-soft">Down payment</span><b className="font-display text-[15px] text-ink">{inr(downAmt)}</b></div>
              <div className="flex items-center justify-between gap-3"><span className="text-[13.5px] text-ink-soft">Total cost of vehicle</span><b className="font-display text-[15px] text-navy-900">{inr(Math.round(total + downAmt))}</b></div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a href="#apply" className="btn btn-md btn-navy flex-1">Apply with this plan <ArrowRight size={15} /></a>
            <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer" className="btn btn-md flex-1 bg-[#25d366] text-white hover:brightness-105"><WaIcon size={15} />Share plan</a>
          </div>
        </div>
      </div>

      {/* ---------------- breakdown ---------------- */}
      <div className="grid gap-0 border-t border-line lg:grid-cols-[1.35fr_1fr]">
        <div className="p-6 lg:border-r lg:border-line">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-[17px] font-bold text-ink">Year-by-year repayment</h3>
              <p className="mt-1 flex gap-4 text-[12px] text-ink-soft">
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C_PRINCIPAL }} />Principal</span>
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C_INTEREST }} />Interest</span>
              </p>
            </div>
            <div className="flex rounded-full bg-brand-ivory p-1">
              {([['chart', BarChart3, 'Chart'], ['table', Table2, 'Table']] as const).map(([id, I, l]) => (
                <button key={id} type="button" onClick={() => setView(id)} aria-pressed={view === id} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold', view === id ? 'bg-white text-ink shadow-card' : 'text-ink-faint')}><I size={13} />{l}</button>
              ))}
            </div>
          </div>
          {view === 'chart' ? <YearChart rows={rows} /> : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="table-x">
                <thead><tr><th>Year</th><th className="text-right">Principal</th><th className="text-right">Interest</th><th className="text-right">Balance left</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.year}><td>Year {r.year}</td><td className="text-right">{inr(Math.round(r.principal))}</td><td className="text-right">{inr(Math.round(r.interest))}</td><td className="text-right font-semibold">{inr(Math.round(r.balance))}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-6 p-6">
          {bankRows.length > 0 && (
            <div>
              <h3 className="font-display text-[17px] font-bold text-ink">Compare partner banks</h3>
              <p className="text-[12px] text-ink-faint">Lenders' published starting rates on the same loan and tenure. The final rate is decided by the lender.</p>
              <ul className="mt-3 space-y-2">
                {bankRows.map(({ b, r, inst: bi }, i) => (
                  <li key={b.id}>
                    <button type="button" onClick={() => setRate(r)} className={cn('flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition hover:border-navy-300', Math.abs(rate - r) < 0.001 ? 'border-navy-900 bg-navy-50' : 'border-line bg-white')}>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[9px] font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold text-ink">{b.name}</span><span className="text-[11.5px] text-ink-faint">from {r}% p.a.</span></span>
                      <span className="text-right"><b className="block font-display text-[14px] text-ink">{inr(Math.round(bi))}</b>{i === 0 && <span className="text-[10.5px] font-bold text-navy-600">Lowest</span>}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {best && worst && best !== worst && <p className="mt-3 flex items-start gap-2 rounded-xl bg-gold-50 p-3 text-[12.5px] text-ink"><Sparkles size={15} className="mt-0.5 shrink-0 text-gold-700" />Choosing {best.b.short} over {worst.b.short} saves about <b>{inr(Math.round((worst.inst - best.inst) * n))}</b> over the loan.</p>}
            </div>
          )}

          <div>
            <h3 className="flex items-center gap-2 font-display text-[17px] font-bold text-ink"><Gauge size={17} className="text-navy-600" />Can I afford it?</h3>
            <label className="mt-2 block">
              <span className="label">Your monthly income (approx.)</span>
              <div className="relative"><span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-faint">₹</span>
                <input className="input pl-7" inputMode="numeric" placeholder="e.g. 45000" value={income || ''} onChange={(e) => setIncome(Number(e.target.value.replace(/\D/g, '')) || 0)} /></div>
            </label>
            {income > 0 && (() => {
              const pct = Math.round(ratio * 100);
              const zone = ratio <= 0.35 ? { c: '#1f8a5b', bg: 'bg-emerald-50', t: 'Comfortable', d: 'Your instalment is well within your income.', I: CheckCircle2 }
                : ratio <= 0.5 ? { c: '#b7791f', bg: 'bg-amber-50', t: 'Manageable', d: 'Consider a longer tenure or a bigger down payment.', I: AlertTriangle }
                  : { c: '#c0392b', bg: 'bg-red-50', t: 'Stretched', d: 'Banks usually prefer instalments under 50% of income.', I: AlertTriangle };
              return (
                <div className={cn('mt-3 rounded-xl p-3', zone.bg)}>
                  <div className="relative h-2.5 overflow-hidden rounded-full bg-white">
                    <div className="absolute inset-y-0 left-0 rounded-full transition-all duration-500" style={{ width: `${Math.min(100, pct)}%`, background: zone.c }} />
                    <span className="absolute inset-y-0 left-[35%] w-[2px] bg-white" /><span className="absolute inset-y-0 left-1/2 w-[2px] bg-white" />
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-[13px] font-bold text-ink"><zone.I size={15} style={{ color: zone.c }} />{zone.t} · {pct}% of income</p>
                  <p className="text-[12px] text-ink-soft">{zone.d}</p>
                </div>
              );
            })()}
          </div>
          <button type="button" onClick={() => navigator.clipboard?.writeText(share)} className="hidden items-center gap-1.5 text-[12px] font-semibold text-navy-700 hover:underline sm:inline-flex"><Share2 size={13} />Copy plan text</button>
        </div>
      </div>
    </section>
  );
}
