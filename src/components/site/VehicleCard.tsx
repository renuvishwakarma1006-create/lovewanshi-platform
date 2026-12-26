import { Link } from 'react-router-dom';
import { vehiclePath } from '@/lib/vehicle-url.js';
import { ArrowUpRight, Calendar, Fuel, Gauge, Heart, MapPin, Zap } from 'lucide-react';
import type { Vehicle } from '@/types';
import { VehicleArt, type Scene } from './VehicleArt';
import { inr, cn } from '@/lib/format';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { Badge } from '@/components/ui';

const sceneFor = (v: Vehicle): Scene => (v.category === 'tractor' || v.category === 'harvester' ? (v.condition === 'new' ? 'studio' : 'field') : v.condition === 'new' ? 'studio' : 'dusk');

export function VehicleCard({ v, onFinance, layout = 'grid', priority }: { v: Vehicle; onFinance?: (v: Vehicle) => void; layout?: 'grid' | 'list'; priority?: boolean }) {
  const { t } = useI18n();
  const { state, actions } = useStore();
  const saved = state.saved.includes(v.id);
  const list = layout === 'list';
  return (
    <article className={cn('group card overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift', list && 'sm:flex')}>
      <div className={cn('relative overflow-hidden bg-navy-900', list ? 'aspect-[16/10] sm:aspect-auto sm:w-[320px] sm:shrink-0' : 'aspect-[16/10]')}>
        <Link to={vehiclePath(v)} aria-label={`${v.brand} ${v.model}`}>
          <VehicleArt category={v.category} color={v.color} src={v.photos?.[0]} priority={priority} scene={sceneFor(v)} className="transition duration-700 group-hover:scale-[1.04]" label={`${v.condition === 'new' ? 'New' : 'Used'} ${v.brand} ${v.model} ${v.category === 'jcb' ? 'JCB' : v.category}`} />
        </Link>
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Badge tone={v.condition === 'new' ? 'gold' : 'navy'} className="shadow-sm">{v.condition === 'new' ? t('common.new') : t('common.used')}</Badge>
          {v.status === 'reserved' && <Badge tone="amber">Reserved</Badge>}
        </div>
        <button onClick={() => actions.toggleSaved(v.id)} aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save vehicle'}
          className={cn('absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full backdrop-blur transition', saved ? 'bg-gold-400 text-navy-900' : 'bg-white/85 text-navy-900 hover:bg-white')}>
          <Heart size={16} className={saved ? 'fill-current' : ''} />
        </button>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-caps text-[10.5px] text-gold-700">{v.brand}</p>
            <h3 className="mt-0.5 truncate font-display text-lg font-semibold text-ink"><Link to={vehiclePath(v)} className="hover:text-navy-600">{v.model}</Link></h3>
          </div>
          <Link to={vehiclePath(v)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e4e7ee] text-navy-900 transition group-hover:border-navy-900 group-hover:bg-navy-900 group-hover:text-white" aria-label={t('common.viewDetails')}><ArrowUpRight size={16} /></Link>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-[13px] text-ink-faint"><MapPin size={13} />{v.location}, MP</p>
        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12.5px] text-ink-soft">
          <li className="flex items-center gap-1.5"><Calendar size={13} className="text-ink-faint" />{v.year}</li>
          <li className="flex items-center gap-1.5"><Zap size={13} className="text-ink-faint" />{v.power}</li>
          <li className="flex items-center gap-1.5"><Fuel size={13} className="text-ink-faint" />{v.fuel}</li>
          <li className="flex items-center gap-1.5"><Gauge size={13} className="text-ink-faint" />{v.usage}</li>
        </ul>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#eef0f4] pt-4 [margin-top:max(1rem,auto)]">
          <div>
            <p className="figure text-[22px] text-ink"><span className="rupee">₹</span>{inr(v.price).slice(1)}</p>
            {v.financeAvailable && <p className="text-[11px] text-emerald-700">EMI from {inr(Math.round((v.price * 0.8 * 0.0207) / 100) * 100)}/mo*</p>}
          </div>
          <div className="flex gap-2">
            {onFinance && <button onClick={() => onFinance(v)} className="btn btn-sm btn-outline">{t('common.financeEnquiry')}</button>}
            <Link to={vehiclePath(v)} className="btn btn-sm btn-navy">{t('common.viewDetails')}</Link>
          </div>
        </div>
      </div>
    </article>
  );
}
