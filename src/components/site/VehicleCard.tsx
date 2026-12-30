import { Link } from 'react-router-dom';
import { vehiclePath } from '@/lib/vehicle-url.js';
import { Heart, MapPin } from 'lucide-react';
import type { Vehicle } from '@/types';
import { VehicleArt } from './VehicleArt';
import { inr, cn } from '@/lib/format';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { Badge } from '@/components/ui';

/** Two cards stand next to each other on a phone, so a photo of half the screen is enough. */
const PHOTO_SIZES = '(min-width: 1280px) 400px, 50vw';

/** On phones the whole card opens the vehicle; its page has the finance enquiry, call and WhatsApp buttons. */
export function VehicleCard({ v, onFinance, layout = 'grid', priority }: { v: Vehicle; onFinance?: (v: Vehicle) => void; layout?: 'grid' | 'list'; priority?: boolean }) {
  const { t } = useI18n();
  const { state, actions } = useStore();
  const saved = state.saved.includes(v.id);
  const list = layout === 'list';
  return (
    <article data-m="card" data-flip={v.id} data-tilt className={cn('lift group card relative flex h-full flex-col overflow-hidden hover:border-navy-700', list && 'sm:h-auto sm:flex-row')}>
      <div className={cn('lift-edge relative overflow-hidden bg-brand-cream', list ? 'aspect-[4/3] sm:aspect-auto sm:w-[320px] sm:shrink-0' : 'aspect-[4/3] sm:aspect-[16/10]')}>
        <Link to={vehiclePath(v)} aria-label={`${v.brand} ${v.model}`}>
          <VehicleArt category={v.category} color={v.color} src={v.photos?.[0]} priority={priority} sizes={PHOTO_SIZES} scene="white" className="lift-img" label={`${v.condition === 'new' ? 'New' : 'Used'} ${v.brand} ${v.model} ${v.category === 'jcb' ? 'JCB' : v.category === 'pickup' ? 'loading vehicle' : v.category}`} />
        </Link>
        <div className="absolute left-2 top-2 flex gap-1.5 sm:left-3 sm:top-3">
          <Badge tone={v.condition === 'new' ? 'gold' : 'navy'}>{v.condition === 'new' ? t('common.new') : t('common.used')}</Badge>
          {v.status === 'reserved' && <Badge tone="amber">Reserved</Badge>}
        </div>
        <button onClick={() => actions.toggleSaved(v.id)} aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save vehicle'}
          className={cn('beat absolute right-1.5 top-1.5 z-[2] flex h-11 w-11 max-sm:scale-[.82] max-sm:origin-top-right sm:right-2 sm:top-2 items-center justify-center rounded-full border border-line transition-colors', saved ? 'bg-gold-400 text-navy-900' : 'bg-white text-navy-900 hover:bg-white')}>
          <Heart size={16} className={saved ? 'fill-current' : ''} />
        </button>
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-5">
        <p className="truncate text-xs font-medium text-gold-700 sm:text-sm">{v.brand}</p>
        <h3 className="mt-0.5 line-clamp-2 text-lg leading-tight text-ink sm:text-2xl sm:leading-tight"><Link to={vehiclePath(v)} className="hover:text-navy-600 max-sm:after:absolute max-sm:after:inset-0 max-sm:after:z-[1] max-sm:after:content-['']">{v.model}</Link></h3>
        <ul className="mt-1.5 flex flex-wrap gap-x-2 text-[13px] text-ink-faint sm:mt-2 sm:text-sm [&>li:not(:last-child)]:after:ml-2 [&>li:not(:last-child)]:after:text-gold-500 [&>li:not(:last-child)]:after:content-['|']">
          {[v.year, v.power, v.fuel, v.usage].filter((x) => String(x ?? '').trim()).map((x, i) => <li key={i}>{x}</li>)}
        </ul>
        <p className="mt-1 hidden items-center gap-1.5 text-sm text-ink-faint sm:flex"><MapPin size={14} />{v.location}, MP</p>
        <div className="mt-auto pt-2.5 sm:pt-4">
          <p className="figure text-lg text-navy-900 sm:text-2xl">{inr(v.price)}</p>
          {v.financeAvailable && <p className="text-xs text-ink-faint sm:text-sm">EMI from {inr(Math.round((v.price * 0.8 * 0.0207) / 100) * 100)}/mo*</p>}
          <div className="mt-4 hidden flex-wrap gap-2 sm:flex">
            <Link to={vehiclePath(v)} className="btn btn-md btn-navy flex-1 px-3">{t('common.viewDetails')}</Link>
            {onFinance && <button onClick={() => onFinance(v)} className="btn btn-md btn-outline flex-1 px-3">{t('common.financeEnquiry')}</button>}
          </div>
        </div>
      </div>
    </article>
  );
}
