import { useMemo, useState } from 'react';
import { useFlip } from '@/motion/motion';
import { Roll } from '@/motion/parts';
import { RoadLoader } from '@/motion/RoadLoader';
import { FaqBlock } from '@/components/site/FaqList';
import { Link, useSearchParams } from 'react-router-dom';
import { VEHICLE_CATEGORIES } from '@/lib/vehicle-url.js';
import { BadgeCheck, ChevronDown, Fuel, IndianRupee, LayoutGrid, List, MapPin, Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Truck, User, X } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES, placesIn, runsOn } from '@/data/catalog';
import { VehicleCard } from '@/components/site/VehicleCard';
import { PageHero } from '@/components/site/SiteLayout';
import { instalment } from '@/lib/emi';
import { EmptyState, Modal, SearchBox, Select } from '@/components/ui';
import { FinanceForm } from '@/components/shared/Forms';
import { cn, inr } from '@/lib/format';
import type { Vehicle, VehicleCategory } from '@/types';
import { firstOwner } from '@/lib/owners';

const CAT_IMG: Record<VehicleCategory, string> = { car: 'cars', tractor: 'tractor', pickup: 'pickup', matador: 'matador', jcb: 'jcb', harvester: 'harvester' };
const LAKH = 100000;
/** Indicative EMI used by the budget filter: 20% down, 9.5% p.a., 60 months. */
export const estEmi = (v: Vehicle) => Math.round(instalment(v.price * 0.8, 9.5, 60));
const transType = (v: Vehicle) => (/auto|ivt|hydrostatic|cvt/i.test(v.transmission) ? 'automatic' : 'manual');
const listParam = (p: URLSearchParams, k: string) => (p.get(k) ?? '').split(',').filter(Boolean);

const PRICE_PRESETS: [string, number, number][] = [['Under ₹5 L', 0, 5], ['₹5–10 L', 5, 10], ['₹10–20 L', 10, 20], ['Above ₹20 L', 20, 0]];
const EMI_STEPS = [0, 10000, 15000, 20000, 30000, 50000, 75000];
const YEARS = [['', 'Any'], ['2025', '2025+'], ['2023', '2023+'], ['2020', '2020+'], ['2015', '2015+']] as const;
const SORTS = [['newest', 'inv.sort.newest'], ['priceAsc', 'inv.sort.priceAsc'], ['priceDesc', 'inv.sort.priceDesc'], ['yearDesc', 'Model year: newest'], ['emiAsc', 'Lowest EMI']] as const;

function Section({ title, icon, count, children, open: initial = true }: { title: string; icon: React.ReactNode; count?: number; children: React.ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={open}>
        <span className="flex items-center gap-2 text-base font-semibold text-ink"><span className="text-navy-600">{icon}</span>{title}
          {!!count && <span className="rounded-md bg-gold-300 px-1.5 text-xs font-semibold text-navy-900">{count}</span>}</span>
        <ChevronDown size={16} className={cn('text-ink-faint transition', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-3 animate-fadeUp">{children}</div>}
    </div>
  );
}

function Pill({ active, onClick, children, n }: { active: boolean; onClick: () => void; children: React.ReactNode; n?: number }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} disabled={!active && n === 0}
      className={cn('chip border transition disabled:cursor-not-allowed disabled:opacity-40', active ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>
      {children}{n !== undefined && <span className={cn('text-xs', active ? 'text-white/70' : 'text-ink-faint')}>{n}</span>}
    </button>
  );
}

function Check({ checked, onChange, label, n }: { checked: boolean; onChange: () => void; label: React.ReactNode; n: number }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-sm transition hover:bg-brand-ivory', !checked && n === 0 && 'opacity-40')}>
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 rounded border-line accent-[#073B32]" />
      <span className="min-w-0 flex-1 truncate text-ink">{label}</span><span className="text-xs text-ink-faint">{n}</span>
    </label>
  );
}

function Toggle({ on, onClick, icon, label, sub }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string; sub: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className="flex w-full items-center gap-3 rounded-xl px-1 py-1.5 text-left">
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded', on ? 'bg-navy-900 text-gold-300' : 'bg-brand-ivory text-navy-700')}>{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-ink">{label}</span><span className="block text-xs text-ink-faint">{sub}</span></span>
      <span className={cn('relative h-5 w-9 shrink-0 rounded-full transition', on ? 'bg-navy-600' : 'bg-line')}><span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left]', on ? 'left-[18px]' : 'left-0.5')} /></span>
    </button>
  );
}

/** Two-thumb price slider with a small histogram of stock prices above it. */
function PriceRange({ lo, hi, bounds, prices, onChange }: { lo: number; hi: number; bounds: [number, number]; prices: number[]; onChange: (lo: number, hi: number) => void }) {
  const [bMin, bMax] = bounds;
  const span = Math.max(1, bMax - bMin);
  const bins = 18;
  const hist = Array.from({ length: bins }, () => 0);
  prices.forEach((p) => { hist[Math.min(bins - 1, Math.floor(((p - bMin) / span) * bins))]++; });
  const hMax = Math.max(1, ...hist);
  const pLo = ((lo - bMin) / span) * 100, pHi = ((hi - bMin) / span) * 100;
  return (
    <div>
      <div className="flex h-12 items-end gap-[2px] px-[11px]" aria-hidden>
        {hist.map((h, i) => {
          const mid = ((i + 0.5) / bins) * 100;
          return <span key={i} className={cn('flex-1 rounded-t-xl transition-colors', mid >= pLo && mid <= pHi ? 'bg-navy-600' : 'bg-line')} style={{ height: `${Math.max(6, (h / hMax) * 100)}%` }} />;
        })}
      </div>
      <div className="range-dual relative h-[22px]" style={{ '--lo': `${pLo}%`, '--hi': `${pHi}%` } as React.CSSProperties}>
        <input type="range" min={bMin} max={bMax} step={LAKH / 2} value={lo} onChange={(e) => onChange(Math.min(Number(e.target.value), hi - LAKH / 2), hi)} aria-label="Minimum price" />
        <input type="range" min={bMin} max={bMax} step={LAKH / 2} value={hi} onChange={(e) => onChange(lo, Math.max(Number(e.target.value), lo + LAKH / 2))} aria-label="Maximum price" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <span className="rounded-lg border border-line bg-white px-2.5 py-1.5"><span className="block text-xs text-ink-faint">Min</span><b>{inr(lo, true)}</b></span>
        <span className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-right"><span className="block text-xs text-ink-faint">Max</span><b>{inr(hi, true)}</b></span>
      </div>
    </div>
  );
}

export default function Inventory() {
  const { t, lang } = useI18n();
  const { state, publicReady } = useStore();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [mobileFilters, setMobileFilters] = useState(false);
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const [brandQ, setBrandQ] = useState('');

  const stock = useMemo(() => state.vehicles.filter((v) => v.status !== 'sold'), [state.vehicles]);
  const bounds = useMemo<[number, number]>(() => {
    if (!stock.length) return [0, 50 * LAKH];
    return [Math.floor(Math.min(...stock.map((v) => v.price)) / LAKH) * LAKH, Math.ceil(Math.max(...stock.map((v) => v.price)) / LAKH) * LAKH];
  }, [stock]);

  // ---- read filters from the URL (old links with ?price= and ?location= still work) ----
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const condition = params.get('condition') ?? '';
  const brands = listParam(params, 'brand');
  const fuels = listParam(params, 'fuel');
  const locs = [...listParam(params, 'loc'), ...listParam(params, 'location')];
  const places = [...new Set([...placesIn(state.vehicles, []), ...locs])].sort();
  const trans = params.get('trans') ?? '';
  const year = Number(params.get('year') ?? 0);
  const emiMax = Number(params.get('emi') ?? 0);
  const legacy = (params.get('price') ?? '').split('-').map(Number);
  const pmin = Number(params.get('pmin') ?? (legacy.length === 2 ? legacy[0] : 0)) || 0;
  const pmaxRaw = Number(params.get('pmax') ?? (legacy.length === 2 ? legacy[1] : 0)) || 0;
  const pmax = pmaxRaw && pmaxRaw < 9e7 ? pmaxRaw : 0;
  const owner1 = params.get('owner1') === '1';
  const fin = params.get('fin') === '1';
  const ready = params.get('ready') === '1';
  const sort = params.get('sort') ?? 'newest';

  const update = (patch: Record<string, string>) => {
    const p = new URLSearchParams(params);
    if ('pmin' in patch || 'pmax' in patch) p.delete('price');
    if ('loc' in patch) p.delete('location');
    Object.entries(patch).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p, { replace: true });
  };
  const set = (k: string, v: string) => update({ [k]: v });
  const toggleIn = (k: string, list: string[], v: string) => set(k, (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]).join(','));

  // ---- one predicate per facet, so each facet can count "what you'd get if you picked this" ----
  const preds = useMemo(() => {
    const s = q.trim().toLowerCase();
    return {
      q: (v: Vehicle) => !s || `${v.brand} ${v.model} ${v.category} ${CATEGORIES.find((c) => c.id === v.category)?.en ?? ''} ${v.fuel} ${v.location}`.toLowerCase().includes(s),
      category: (v: Vehicle) => !category || v.category === category,
      condition: (v: Vehicle) => !condition || v.condition === condition,
      brand: (v: Vehicle) => !brands.length || brands.includes(v.brand),
      fuel: (v: Vehicle) => !fuels.length || fuels.some((f) => runsOn(v.fuel, f)),
      loc: (v: Vehicle) => !locs.length || locs.includes(v.location),
      trans: (v: Vehicle) => !trans || transType(v) === trans,
      year: (v: Vehicle) => !year || v.year >= year,
      price: (v: Vehicle) => v.price >= pmin && (!pmax || v.price <= pmax),
      emi: (v: Vehicle) => !emiMax || estEmi(v) <= emiMax,
      owner1: (v: Vehicle) => !owner1 || firstOwner(v),
      fin: (v: Vehicle) => !fin || v.financeAvailable,
      ready: (v: Vehicle) => !ready || v.status === 'available',
    };
  }, [q, category, condition, brands.join(), fuels.join(), locs.join(), trans, year, pmin, pmax, emiMax, owner1, fin, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  type Key = keyof typeof preds;
  const without = (skip: Key) => stock.filter((v) => (Object.keys(preds) as Key[]).every((k) => k === skip || preds[k](v)));
  const countBy = (skip: Key, f: (v: Vehicle) => string) => without(skip).reduce<Record<string, number>>((m, v) => { const k = f(v); m[k] = (m[k] ?? 0) + 1; return m; }, {});

  const results = useMemo(() => {
    const r = stock.filter((v) => (Object.keys(preds) as Key[]).every((k) => preds[k](v)));
    const by: Record<string, (a: Vehicle, b: Vehicle) => number> = {
      priceAsc: (a, b) => a.price - b.price, priceDesc: (a, b) => b.price - a.price, yearDesc: (a, b) => b.year - a.year || a.price - b.price,
      emiAsc: (a, b) => estEmi(a) - estEmi(b), newest: (a, b) => b.listedAt.localeCompare(a.listedAt),
    };
    return r.sort(by[sort] ?? by.newest);
  }, [stock, preds, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const catN = countBy('category', (v) => v.category);
  const condN = countBy('condition', (v) => v.condition);
  const brandN = countBy('brand', (v) => v.brand);
  const fuelN = Object.fromEntries(Array.from(new Set(stock.flatMap((v) => [v.fuel, ...v.fuel.split(' + ')]))).map((f) => [f, without('fuel').filter((v) => runsOn(v.fuel, f)).length]));
  const locN = countBy('loc', (v) => v.location);
  const transN = countBy('trans', transType);
  const allBrands = useMemo(() => Array.from(new Set(stock.map((v) => v.brand))).sort(), [stock]);
  const allFuels = useMemo(() => Array.from(new Set(stock.flatMap((v) => [v.fuel, ...v.fuel.split(' + ')]))).sort(), [stock]);
  const lo = Math.max(bounds[0], pmin || bounds[0]);
  const hi = Math.min(bounds[1], pmax || bounds[1]);

  // ---- active filter chips ----
  const chips: { label: string; clear: Record<string, string> }[] = [];
  if (q) chips.push({ label: `“${q}”`, clear: { q: '' } });
  if (category) chips.push({ label: CATEGORIES.find((c) => c.id === category)?.en.split(' /')[0] ?? category, clear: { category: '' } });
  if (condition) chips.push({ label: condition === 'new' ? 'New' : 'Used', clear: { condition: '' } });
  brands.forEach((b) => chips.push({ label: b, clear: { brand: brands.filter((x) => x !== b).join(',') } }));
  fuels.forEach((f) => chips.push({ label: f, clear: { fuel: fuels.filter((x) => x !== f).join(',') } }));
  locs.forEach((l) => chips.push({ label: l, clear: { loc: locs.filter((x) => x !== l).join(','), location: '' } }));
  if (trans) chips.push({ label: trans === 'automatic' ? 'Automatic' : 'Manual', clear: { trans: '' } });
  if (year) chips.push({ label: `${year} or newer`, clear: { year: '' } });
  if (pmin || pmax) chips.push({ label: `${inr(lo, true)} – ${inr(hi, true)}`, clear: { pmin: '', pmax: '', price: '' } });
  if (emiMax) chips.push({ label: `EMI ≤ ${inr(emiMax, true)}/mo`, clear: { emi: '' } });
  if (owner1) chips.push({ label: 'First owner', clear: { owner1: '' } });
  if (fin) chips.push({ label: 'Finance available', clear: { fin: '' } });
  if (ready) chips.push({ label: 'Ready to deliver', clear: { ready: '' } });
  const clearAll = () => setParams(sort !== 'newest' ? { sort } : {}, { replace: true });

  const filters = (
    <div className="space-y-4">
      <Section title={t('inv.category')} icon={<Truck size={15} />} count={category ? 1 : 0}>
        <div className="grid grid-cols-3 gap-2">
          {CATEGORIES.map((c) => {
            const on = category === c.id;
            const n = catN[c.id] ?? 0;
            return (
              <button key={c.id} type="button" onClick={() => set('category', on ? '' : c.id)} aria-pressed={on} disabled={!on && n === 0}
                className={cn('group overflow-hidden rounded-xl border text-center transition disabled:opacity-40', on ? 'border-navy-900 ring-2 ring-navy-900/15' : 'border-line hover:border-navy-300')}>
                <img src={`/images/cat-${CAT_IMG[c.id]}.webp`} alt="" loading="lazy" decoding="async" width={318} height={208} className="pick aspect-[3/2] w-full object-cover" />
                <span className={cn('block px-1 py-1 text-xs font-semibold leading-tight', on ? 'bg-navy-900 text-white' : 'bg-white text-ink')}>{lang === 'hi' ? c.hi : c.en.split(' /')[0]}<span className={cn('block font-normal tabular-nums', on ? 'text-white/70' : 'text-ink-faint')}>{n}</span></span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title={t('inv.condition')} icon={<BadgeCheck size={15} />} count={condition ? 1 : 0}>
        <div className="grid grid-cols-3 gap-1 rounded-md bg-brand-ivory p-1">
          {[['', t('common.all'), (condN.new ?? 0) + (condN.used ?? 0)], ['new', t('common.new'), condN.new ?? 0], ['used', t('common.used'), condN.used ?? 0]].map(([id, l, n]) => (
            <button key={id as string} type="button" onClick={() => set('condition', id as string)} className={cn('min-h-[40px] rounded text-sm font-semibold transition-colors', condition === id ? 'bg-navy-900 text-white shadow-card' : 'text-ink-soft hover:text-ink')}>{l} <span className="text-xs opacity-70">{n}</span></button>
          ))}
        </div>
      </Section>

      <Section title="Budget" icon={<IndianRupee size={15} />} count={(pmin || pmax ? 1 : 0) + (emiMax ? 1 : 0)}>
        <PriceRange lo={lo} hi={hi} bounds={bounds} prices={without('price').map((v) => v.price)} onChange={(a, b) => update({ pmin: a > bounds[0] ? String(a) : '', pmax: b < bounds[1] ? String(b) : '' })} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map(([l, a, b]) => {
            const on = pmin === a * LAKH && (b ? pmax === b * LAKH : !pmax) && (a > 0 || b > 0);
            return <Pill key={l} active={on} onClick={() => update(on ? { pmin: '', pmax: '' } : { pmin: a ? String(a * LAKH) : '', pmax: b ? String(b * LAKH) : '' })}>{l}</Pill>;
          })}
        </div>
        <div className="mt-4 rounded-xl bg-gold-50 p-3">
          <p className="flex items-center justify-between text-xs font-semibold text-ink"><span className="flex items-center gap-1.5"><Sparkles size={13} className="text-gold-700" />Monthly EMI up to</span><b>{emiMax ? inr(emiMax) : 'Any'}</b></p>
          <input type="range" className="range mt-2" min={0} max={EMI_STEPS.length - 1} step={1} value={Math.max(0, EMI_STEPS.indexOf(emiMax))} style={{ '--p': `${(Math.max(0, EMI_STEPS.indexOf(emiMax)) / (EMI_STEPS.length - 1)) * 100}%` } as React.CSSProperties}
            onChange={(e) => set('emi', EMI_STEPS[Number(e.target.value)] ? String(EMI_STEPS[Number(e.target.value)]) : '')} aria-label="Maximum monthly EMI" />
          <p className="text-xs text-ink-faint">Estimate with 20% down, 9.5% p.a., 5 years</p>
        </div>
      </Section>

      <Section title={t('inv.brand')} icon={<ShieldCheck size={15} />} count={brands.length}>
        {allBrands.length > 6 && (
          <div className="relative mb-2"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input value={brandQ} onChange={(e) => setBrandQ(e.target.value)} placeholder="Find a brand" className="input h-9 pl-8 text-sm" aria-label="Find a brand" /></div>
        )}
        <div className="scrollbar-thin max-h-[220px] overflow-y-auto pr-1">
          {allBrands.filter((b) => b.toLowerCase().includes(brandQ.toLowerCase())).map((b) => <Check key={b} checked={brands.includes(b)} onChange={() => toggleIn('brand', brands, b)} label={b} n={brandN[b] ?? 0} />)}
        </div>
      </Section>

      <Section title="Model year" icon={<Settings2 size={15} />} count={year ? 1 : 0} open={false}>
        <div className="flex flex-wrap gap-1.5">{YEARS.map(([y, l]) => <Pill key={y} active={String(year || '') === y} onClick={() => set('year', y)}>{l}</Pill>)}</div>
      </Section>

      <Section title="Fuel & transmission" icon={<Fuel size={15} />} count={fuels.length + (trans ? 1 : 0)} open={false}>
        <div className="flex flex-wrap gap-1.5">{allFuels.map((f) => <Pill key={f} active={fuels.includes(f)} onClick={() => toggleIn('fuel', fuels, f)} n={fuelN[f] ?? 0}>{f}</Pill>)}</div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(['manual', 'automatic'] as const).map((m) => <Pill key={m} active={trans === m} onClick={() => set('trans', trans === m ? '' : m)} n={transN[m] ?? 0}>{m === 'manual' ? 'Manual / gear' : 'Automatic'}</Pill>)}
        </div>
      </Section>

      <Section title={t('common.location')} icon={<MapPin size={15} />} count={locs.length} open={false}>
        <div className="grid grid-cols-1 gap-x-2 sm:grid-cols-2 lg:grid-cols-1">{places.map((l) => <Check key={l} checked={locs.includes(l)} onChange={() => toggleIn('loc', locs, l)} label={l} n={locN[l] ?? 0} />)}</div>
      </Section>

      <Section title="More options" icon={<SlidersHorizontal size={15} />} count={[owner1, fin, ready].filter(Boolean).length}>
        <div className="space-y-1">
          <Toggle on={fin} onClick={() => set('fin', fin ? '' : '1')} icon={<IndianRupee size={15} />} label="Finance available" sub="Bank loan can be arranged" />
          <Toggle on={owner1} onClick={() => set('owner1', owner1 ? '' : '1')} icon={<User size={15} />} label="First owner only" sub="New, or used with one owner" />
          <Toggle on={ready} onClick={() => set('ready', ready ? '' : '1')} icon={<BadgeCheck size={15} />} label="Ready to deliver" sub="Hide reserved vehicles" />
        </div>
      </Section>
    </div>
  );

  // cards that stay after a filter or sort glide to their new place
  const grid = useFlip<HTMLDivElement>(`${view}|${results.map((v) => v.id).join()}`);
  return (
    <>
      <PageHero eyebrow={`${stock.length} vehicles · Bawdikheda, Madhya Pradesh`} title={t('inv.title')} sub={t('inv.sub')}>
        <div className="mt-8 max-w-xl"><SearchBox value={q} onChange={(v) => set('q', v)} placeholder={t('inv.searchPh')} /></div>
      </PageHero>
      <section className="bg-surface-muted py-10">
        <div className="container-x grid gap-8 lg:grid-cols-[300px_1fr]">
          <aside className="hidden lg:block">
            <div className="scrollbar-thin sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-xl border border-line bg-white p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-elegant flex items-center gap-2 text-xl"><SlidersHorizontal size={16} />{t('inv.filters')}</p>
                {chips.length > 0 && <button onClick={clearAll} className="text-xs font-semibold text-gold-700 hover:underline">{t('common.reset')}</button>}
              </div>
              {filters}
            </div>
          </aside>
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-soft"><b className="font-display text-lg text-ink"><Roll>{results.length}</Roll></b> {t('inv.results')}</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setMobileFilters(true)} className="btn btn-md btn-outline lg:hidden"><SlidersHorizontal size={15} />{t('inv.filters')}{chips.length > 0 && <span className="rounded-md bg-gold-400 px-1.5 text-xs text-navy-900">{chips.length}</span>}</button>
                <Select value={sort} onChange={(e) => set('sort', e.target.value === 'newest' ? '' : e.target.value)} className="h-11 w-[200px] phone-sm:w-[150px]" aria-label={t('inv.sort')}>
                  {SORTS.map(([id, k]) => <option key={id} value={id}>{k.startsWith('inv.') ? t(k as 'inv.sort.newest') : k}</option>)}
                </Select>
                <div className="hidden rounded-md border border-line bg-white p-0.5 sm:flex">
                  {(['grid', 'list'] as const).map((m) => (
                    <button key={m} onClick={() => setView(m)} aria-pressed={view === m} aria-label={`${m} view`} className={cn('rounded p-2.5', view === m ? 'bg-navy-900 text-white' : 'text-ink-faint')}>{m === 'grid' ? <LayoutGrid size={15} /> : <List size={15} />}</button>
                  ))}
                </div>
              </div>
            </div>
            {chips.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {chips.map((c) => (
                  <button key={c.label} onClick={() => update(c.clear)} className="inline-flex animate-fadeUp items-center gap-1.5 rounded-md border border-navy-200 bg-white py-1 pl-3 pr-1.5 text-xs font-medium text-navy-900 shadow-sm transition hover:border-navy-400">
                    {c.label}<span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy-50"><X size={11} /></span>
                  </button>
                ))}
                <button onClick={clearAll} className="text-xs font-semibold text-gold-700 hover:underline">Clear all</button>
              </div>
            )}
            {results.length === 0 ? (
              <div className="card">{!publicReady ? <div role="status" className="flex min-h-[320px] flex-col items-center justify-center gap-4 text-sm text-ink-soft"><RoadLoader />Loading vehicles…</div> : state.vehicles.length === 0 ? <EmptyState figure="rail" title="New stock is being added" text="Tell us what you need and we will call you when it arrives." /> : <EmptyState figure="loupe" title={t('inv.empty')} text="Try removing a filter or searching for another brand." action={<button onClick={clearAll} className="btn btn-md btn-navy">{t('common.reset')}</button>} />}</div>
            ) : (
              <div ref={grid} className={cn('relative grid gap-3 sm:gap-5', view === 'grid' ? 'grid-cols-2 xl:grid-cols-3' : 'max-sm:grid-cols-2 grid-cols-1')}>
                <h2 className="sr-only">{lang === 'hi' ? 'उपलब्ध वाहन' : 'Vehicles in stock'}</h2>
                {results.map((v, i) => <VehicleCard key={v.id} v={v} layout={view} onFinance={setFinanceFor} priority={i < 2} />)}
              </div>
            )}
          </div>
        </div>
      </section>
      <Modal open={mobileFilters} onClose={() => setMobileFilters(false)} title={t('inv.filters')}
        footer={<div className="flex w-full gap-2">{chips.length > 0 && <button className="btn btn-md btn-outline" onClick={clearAll}>{t('common.reset')}</button>}<button className="btn btn-md btn-navy flex-1" onClick={() => setMobileFilters(false)}>Show {results.length} results</button></div>}>{filters}</Modal>
      <Modal open={!!financeFor} onClose={() => setFinanceFor(null)} title={t('form.finance.title')} subtitle={financeFor ? `${financeFor.brand} ${financeFor.model}` : ''} size="lg">{financeFor && <FinanceForm vehicle={financeFor} />}</Modal>
      {/* links to each kind of vehicle and to the help pages a buyer needs next */}
      <nav aria-label={lang === 'hi' ? 'वाहन के प्रकार' : 'Vehicles by type'} className="container-x pt-12">
        <h2 className="font-display text-2xl font-semibold">{lang === 'hi' ? 'प्रकार के अनुसार वाहन' : 'Browse by type'}</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {VEHICLE_CATEGORIES.map((c) => <li key={c.slug}><Link to={`/vehicles/${c.slug}`} className="inline-flex rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-navy-900 hover:border-gold-400">{lang === 'hi' ? c.hi.name : c.en.name}</Link></li>)}
          <li><Link to="/finance" className="inline-flex rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-navy-900 hover:border-gold-400">{lang === 'hi' ? 'लोन सहायता' : 'Finance help'}</Link></li>
          <li><Link to="/contact?topic=sell" className="inline-flex rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-navy-900 hover:border-gold-400">{lang === 'hi' ? 'अपना वाहन बेचें' : 'Sell your vehicle'}</Link></li>
        </ul>
      </nav>
      <FaqBlock groups={['buying', 'documents']} />
    </>
  );
}
