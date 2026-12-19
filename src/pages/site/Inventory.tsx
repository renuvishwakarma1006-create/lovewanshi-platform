import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES, LOCATIONS } from '@/data/catalog';
import { VehicleCard } from '@/components/site/VehicleCard';
import { PageHero } from '@/components/site/SiteLayout';
import { EmptyState, Modal, SearchBox, Select } from '@/components/ui';
import { FinanceForm } from '@/components/shared/Forms';
import { cn } from '@/lib/format';
import type { Vehicle } from '@/types';

const PRICES = [
  { id: '', label: 'Any price' }, { id: '0-500000', label: 'Under ₹5 Lakh' }, { id: '500000-1000000', label: '₹5 – 10 Lakh' },
  { id: '1000000-2000000', label: '₹10 – 20 Lakh' }, { id: '2000000-99999999', label: 'Above ₹20 Lakh' },
];

export default function Inventory() {
  const { t, lang } = useI18n();
  const { state, publicReady } = useStore();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [mobileFilters, setMobileFilters] = useState(false);
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const condition = params.get('condition') ?? '';
  const brand = params.get('brand') ?? '';
  const price = params.get('price') ?? '';
  const location = params.get('location') ?? '';
  const sort = params.get('sort') ?? 'newest';
  const brands = useMemo(() => Array.from(new Set(state.vehicles.map((v) => v.brand))).sort(), [state.vehicles]);
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    setParams(p, { replace: true });
  };
  const results = useMemo(() => {
    const [min, max] = price ? price.split('-').map(Number) : [0, Infinity];
    const s = q.trim().toLowerCase();
    const r = state.vehicles.filter((v) =>
      v.status !== 'sold' &&
      (!s || `${v.brand} ${v.model} ${v.category}`.toLowerCase().includes(s)) &&
      (!category || v.category === category) && (!condition || v.condition === condition) && (!brand || v.brand === brand) &&
      (!location || v.location === location) && v.price >= min && v.price <= max,
    );
    return r.sort((a, b) => (sort === 'priceAsc' ? a.price - b.price : sort === 'priceDesc' ? b.price - a.price : b.listedAt.localeCompare(a.listedAt)));
  }, [state.vehicles, q, category, condition, brand, price, location, sort]);
  const active = [category, condition, brand, price, location, q].filter(Boolean).length;

  const filters = (
    <div className="grid gap-5">
      <div>
        <p className="label">{t('inv.category')}</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => set('category', '')} className={cn('chip border', !category ? 'border-navy-900 bg-navy-900 text-white' : 'border-[#e4e7ee] bg-white text-ink-soft hover:border-navy-300')}>{t('common.all')}</button>
          {CATEGORIES.map((c) => (
            <button key={c.id} onClick={() => set('category', c.id)} className={cn('chip border', category === c.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-[#e4e7ee] bg-white text-ink-soft hover:border-navy-300')}>{lang === 'hi' ? c.hi : c.en.split(' /')[0]}</button>
          ))}
        </div>
      </div>
      <div>
        <p className="label">{t('inv.condition')}</p>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#eef0f4] p-1">
          {[['', t('common.all')], ['new', t('common.new')], ['used', t('common.used')]].map(([id, l]) => (
            <button key={id} onClick={() => set('condition', id)} className={cn('rounded-lg py-1.5 text-[13px] font-medium', condition === id ? 'bg-white shadow-sm' : 'text-ink-soft')}>{l}</button>
          ))}
        </div>
      </div>
      <label><span className="label">{t('inv.brand')}</span><Select value={brand} onChange={(e) => set('brand', e.target.value)}><option value="">{t('common.all')}</option>{brands.map((b) => <option key={b}>{b}</option>)}</Select></label>
      <label><span className="label">{t('inv.priceRange')}</span><Select value={price} onChange={(e) => set('price', e.target.value)}>{PRICES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></label>
      <label><span className="label">{t('common.location')}</span><Select value={location} onChange={(e) => set('location', e.target.value)}><option value="">{t('common.all')}</option>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></label>
      {active > 0 && <button onClick={() => setParams({}, { replace: true })} className="btn btn-md btn-outline"><X size={14} />{t('common.reset')}</button>}
    </div>
  );

  return (
    <>
      <PageHero eyebrow={`${state.vehicles.length} vehicles · 10 locations`} title={t('inv.title')} sub={t('inv.sub')}>
        <div className="mt-8 max-w-xl"><SearchBox value={q} onChange={(v) => set('q', v)} placeholder={t('inv.searchPh')} /></div>
      </PageHero>
      <section className="bg-surface-muted py-10">
        <div className="container-x grid gap-8 lg:grid-cols-[270px_1fr]">
          <aside className="hidden lg:block">
            <div className="card sticky top-28 p-5">
              <p className="mb-4 flex items-center gap-2 font-display font-semibold"><SlidersHorizontal size={16} />{t('inv.filters')}</p>
              {filters}
            </div>
          </aside>
          <div>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-soft"><b className="text-ink">{results.length}</b> {t('inv.results')}</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setMobileFilters(true)} className="btn btn-md btn-outline lg:hidden"><SlidersHorizontal size={15} />{t('inv.filters')}{active > 0 && <span className="rounded-full bg-gold-400 px-1.5 text-[10px] text-navy-900">{active}</span>}</button>
                <Select value={sort} onChange={(e) => set('sort', e.target.value)} className="h-10 w-[190px]" aria-label={t('inv.sort')}>
                  <option value="newest">{t('inv.sort.newest')}</option><option value="priceAsc">{t('inv.sort.priceAsc')}</option><option value="priceDesc">{t('inv.sort.priceDesc')}</option>
                </Select>
                <div className="hidden rounded-full bg-[#eef0f4] p-1 sm:flex">
                  {(['grid', 'list'] as const).map((m) => (
                    <button key={m} onClick={() => setView(m)} aria-pressed={view === m} aria-label={`${m} view`} className={cn('rounded-full p-2', view === m ? 'bg-white shadow-sm' : 'text-ink-faint')}>{m === 'grid' ? <LayoutGrid size={15} /> : <List size={15} />}</button>
                  ))}
                </div>
              </div>
            </div>
            {results.length === 0 ? (
              <div className="card">{!publicReady ? <EmptyState title="Loading vehicles…" /> : state.vehicles.length === 0 ? <EmptyState title="New stock is being added" text="Tell us what you need and we will call you when it arrives." /> : <EmptyState title={t('inv.empty')} text="Try removing a filter or searching for another brand." action={<button onClick={() => setParams({})} className="btn btn-md btn-navy">{t('common.reset')}</button>} />}</div>
            ) : (
              <div className={cn('grid gap-5', view === 'grid' ? 'sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1')}>
                {results.map((v) => <VehicleCard key={v.id} v={v} layout={view} onFinance={setFinanceFor} />)}
              </div>
            )}
          </div>
        </div>
      </section>
      <Modal open={mobileFilters} onClose={() => setMobileFilters(false)} title={t('inv.filters')} footer={<button className="btn btn-md btn-navy w-full" onClick={() => setMobileFilters(false)}>Show {results.length} results</button>}>{filters}</Modal>
      <Modal open={!!financeFor} onClose={() => setFinanceFor(null)} title={t('form.finance.title')} subtitle={financeFor ? `${financeFor.brand} ${financeFor.model}` : ''} size="lg">{financeFor && <FinanceForm vehicle={financeFor} />}</Modal>
    </>
  );
}
